import { ApiError } from './errors';
import { createSession, loginRateLimit } from './auth';
import { parseCookies } from './http';
import { randomToken, sha256Hex } from './crypto';
import { audit } from './audit';
import type { AdminRole, Env, EnvContext } from '../types';

const OAUTH_COOKIE = '__Host-cce_oauth';
const AUTH_URL = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN_URL = 'https://oauth2.googleapis.com/token';
const USERINFO_URL = 'https://openidconnect.googleapis.com/v1/userinfo';
const OAUTH_TTL_SECONDS = 600;

interface OAuthState {
  state: string;
  verifier: string;
  expiresAt: number;
}

interface GoogleUser {
  sub?: string;
  email?: string;
  email_verified?: boolean;
  hd?: string;
  name?: string;
}

function googleConfig(env: Env): { clientId: string; clientSecret: string } {
  const clientId = env.GOOGLE_CLIENT_ID;
  const clientSecret = env.GOOGLE_CLIENT_SECRET;
  if (!clientId || !clientSecret) {
    throw new ApiError(
      503,
      'GOOGLE_NOT_CONFIGURED',
      'Google Sign-In is not configured. Set GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET in Cloudflare.'
    );
  }
  return { clientId, clientSecret };
}

function base64Url(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(value: string): Uint8Array | null {
  try {
    const base64 = value.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (value.length % 4)) % 4);
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

function redirect(location: string, headers: Headers = new Headers()): Response {
  headers.set('Location', location);
  headers.set('Cache-Control', 'no-store, no-cache, must-revalidate, private');
  return new Response(null, { status: 302, headers });
}

function clearOAuthCookie(headers: Headers): void {
  headers.append('Set-Cookie', `${OAUTH_COOKIE}=; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=0`);
}

function callbackUri(request: Request): string {
  return new URL('/api/admin/auth/google/callback', request.url).toString();
}

export async function googleStart({ request, env }: EnvContext): Promise<Response> {
  const { clientId } = googleConfig(env);
  const state = randomToken(24);
  const verifier = randomToken(48);
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier));
  const challenge = base64Url(new Uint8Array(digest));

  const payload: OAuthState = { state, verifier, expiresAt: Date.now() + OAUTH_TTL_SECONDS * 1000 };
  const encoded = base64Url(new TextEncoder().encode(JSON.stringify(payload)));
  const headers = new Headers();
  headers.append(
    'Set-Cookie',
    `${OAUTH_COOKIE}=${encoded}; HttpOnly; Secure; SameSite=Lax; Path=/; Max-Age=${OAUTH_TTL_SECONDS}`
  );

  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: callbackUri(request),
    response_type: 'code',
    scope: 'openid email profile',
    state,
    code_challenge: challenge,
    code_challenge_method: 'S256',
    access_type: 'online',
    prompt: 'select_account'
  });
  const allowedDomain = env.GOOGLE_ALLOWED_DOMAIN?.trim().toLowerCase();
  if (allowedDomain) params.set('hd', allowedDomain);

  return redirect(`${AUTH_URL}?${params.toString()}`, headers);
}

export async function googleCallback(ctx: EnvContext): Promise<Response> {
  const { request, env, url } = ctx;
  const headers = new Headers();
  clearOAuthCookie(headers);

  const providerError = url.searchParams.get('error');
  if (providerError) return redirect('/admin?error=google_denied', headers);

  const code = url.searchParams.get('code');
  const returnedState = url.searchParams.get('state');
  const rawState = parseCookies(request)[OAUTH_COOKIE];
  const decoded = rawState ? fromBase64Url(rawState) : null;
  let oauth: OAuthState | null = null;
  if (decoded) {
    try {
      const parsed = JSON.parse(new TextDecoder().decode(decoded)) as OAuthState;
      if (parsed.state && parsed.verifier && parsed.expiresAt > Date.now()) oauth = parsed;
    } catch {
      oauth = null;
    }
  }
  if (!code || !returnedState || !oauth || returnedState !== oauth.state) {
    return redirect('/admin?error=invalid_oauth', headers);
  }

  const { clientId, clientSecret } = googleConfig(env);
  const tokenResponse = await fetch(TOKEN_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: clientId,
      client_secret: clientSecret,
      redirect_uri: callbackUri(request),
      grant_type: 'authorization_code',
      code_verifier: oauth.verifier
    }).toString()
  });
  if (!tokenResponse.ok) return redirect('/admin?error=token_failed', headers);

  const tokens = (await tokenResponse.json()) as { access_token?: string };
  if (!tokens.access_token) return redirect('/admin?error=token_failed', headers);

  const userResponse = await fetch(USERINFO_URL, {
    headers: { Authorization: `Bearer ${tokens.access_token}` }
  });
  if (!userResponse.ok) return redirect('/admin?error=userinfo_failed', headers);
  const user = (await userResponse.json()) as GoogleUser;
  const email = user.email?.trim().toLowerCase();
  if (!email || user.email_verified !== true) return redirect('/admin?error=email_not_verified', headers);

  const allowedDomain = env.GOOGLE_ALLOWED_DOMAIN?.trim().toLowerCase();
  if (allowedDomain) {
    const emailDomain = email.split('@')[1]?.toLowerCase();
    const hostedDomain = user.hd?.toLowerCase();
    if (hostedDomain !== allowedDomain && emailDomain !== allowedDomain) {
      return redirect('/admin?error=domain_not_allowed', headers);
    }
  }

  await loginRateLimit(env, request, email);
  const admin = await env.DB.prepare(
    `SELECT id, name, email, role, mfa_enabled, is_active, last_login_at
       FROM admins WHERE email = ? AND is_active = 1`
  )
    .bind(email)
    .first<{
      id: number;
      name: string;
      email: string;
      role: string;
      mfa_enabled: number;
      is_active: number;
      last_login_at: string | null;
    }>();
  if (!admin) return redirect('/admin?error=not_authorized', headers);

  if (admin.mfa_enabled === 1) {
    const challenge = randomToken(24);
    await env.DB.prepare(
      'INSERT INTO admin_mfa_challenges (admin_id, challenge_hash, expires_at) VALUES (?, ?, ?)'
    )
      .bind(admin.id, await sha256Hex(challenge), new Date(Date.now() + 5 * 60_000).toISOString())
      .run();
    return redirect(`/admin?mfa_challenge=${encodeURIComponent(challenge)}`, headers);
  }

  await env.DB.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?')
    .bind(new Date().toISOString(), admin.id)
    .run();
  const { headers: sessionHeaders, csrfToken } = await createSession(env, admin.id);
  clearOAuthCookie(sessionHeaders);
  await audit(
    env,
    {
      admin: {
        id: admin.id,
        name: admin.name,
        email: admin.email,
        role: admin.role as AdminRole,
        mfa_enabled: admin.mfa_enabled,
        is_active: admin.is_active,
        last_login_at: admin.last_login_at
      },
      sessionId: 0,
      csrfToken
    },
    'login',
    'admin',
    admin.id,
    { provider: 'google' },
    request
  );
  return redirect('/admin?login=success', sessionHeaders);
}
