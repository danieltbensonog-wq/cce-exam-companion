import { forbidden, unauthorized } from './errors';
import { getClientIp, originIsAllowed, parseCookies, checkRateLimit } from './http';
import { randomToken, sha256Hex } from './crypto';
import type { AdminRole, AdminUser, Env, SessionContext } from '../types';

export const SESSION_COOKIE = 'cce_session';
export const CSRF_COOKIE = 'cce_csrf';

export function sessionTtl(env: Env): number {
  const value = Number(env.SESSION_TTL_SECONDS || 43200);
  return Number.isFinite(value) && value > 0 ? Math.min(value, 86_400) : 43_200;
}

export async function createSession(env: Env, adminId: number): Promise<{ headers: Headers; csrfToken: string }> {
  const token = randomToken(32);
  const csrfToken = randomToken(24);
  const tokenHash = await sha256Hex(token);
  const csrfHash = await sha256Hex(csrfToken);
  const expiresAt = new Date(Date.now() + sessionTtl(env) * 1000).toISOString();
  await env.DB.prepare(
    'INSERT INTO admin_sessions (admin_id, session_token_hash, csrf_token_hash, expires_at) VALUES (?, ?, ?, ?)'
  )
    .bind(adminId, tokenHash, csrfHash, expiresAt)
    .run();

  const headers = new Headers();
  const secure = 'Secure; ';
  headers.append(
    'Set-Cookie',
    `${SESSION_COOKIE}=${token}; HttpOnly; ${secure}SameSite=Strict; Path=/; Max-Age=${sessionTtl(env)}`
  );
  // The CSRF cookie must be readable by the app so it can echo the token in X-CSRF-Token.
  // The session cookie stays HttpOnly. The token is compared against its D1 hash server-side.
  headers.append('Set-Cookie', `${CSRF_COOKIE}=${csrfToken}; ${secure}SameSite=Strict; Path=/; Max-Age=${sessionTtl(env)}`);
  return { headers, csrfToken };
}

export async function revokeSession(env: Env, request: Request): Promise<void> {
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE];
  if (!token) return;
  const hash = await sha256Hex(token);
  await env.DB.prepare('UPDATE admin_sessions SET revoked_at = ? WHERE session_token_hash = ? AND revoked_at IS NULL')
    .bind(new Date().toISOString(), hash)
    .run();
}

export async function getSession(env: Env, request: Request): Promise<SessionContext | null> {
  const cookies = parseCookies(request);
  const token = cookies[SESSION_COOKIE];
  const csrfToken = cookies[CSRF_COOKIE];
  if (!token || !csrfToken) return null;

  const tokenHash = await sha256Hex(token);
  const csrfHash = await sha256Hex(csrfToken);
  const row = await env.DB.prepare(
    `SELECT s.id AS session_id, s.csrf_token_hash, s.expires_at, s.revoked_at,
            a.id, a.name, a.email, a.role, a.mfa_enabled, a.is_active, a.last_login_at
       FROM admin_sessions s
       JOIN admins a ON a.id = s.admin_id
      WHERE s.session_token_hash = ?`
  )
    .bind(tokenHash)
    .first<Record<string, unknown> & AdminUser & { session_id: number; csrf_token_hash: string; expires_at: string; revoked_at: string | null }>();

  if (!row || row.revoked_at || row.is_active !== 1) return null;
  if (new Date(row.expires_at).getTime() <= Date.now()) return null;
  if (row.csrf_token_hash !== csrfHash) return null;

  return {
    sessionId: row.session_id,
    csrfToken,
    admin: {
      id: row.id,
      name: row.name,
      email: row.email,
      role: row.role,
      mfa_enabled: row.mfa_enabled,
      is_active: row.is_active,
      last_login_at: row.last_login_at
    }
  };
}

export async function requireAdmin(
  env: Env,
  request: Request,
  allowedRoles?: AdminRole[]
): Promise<SessionContext> {
  const session = await getSession(env, request);
  if (!session) unauthorized('Your session has expired. Please sign in again.');

  if (allowedRoles && !allowedRoles.includes(session.admin.role)) forbidden();

  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) {
    if (!originIsAllowed(request, env)) forbidden('Cross-origin request blocked.');
    const headerToken = request.headers.get('X-CSRF-Token');
    if (!headerToken || headerToken !== session.csrfToken) forbidden('Invalid CSRF token.');
  }

  return session;
}

export function canManageData(role: AdminRole): boolean {
  return role === 'SUPER_ADMIN' || role === 'EXAM_ADMIN';
}

export function isSuperAdmin(role: AdminRole): boolean {
  return role === 'SUPER_ADMIN';
}

export async function loginRateLimit(env: Env, request: Request, email: string): Promise<void> {
  const ip = getClientIp(request);
  await checkRateLimit(env, `login:ip:${ip}`, 10, 900);
  await checkRateLimit(env, `login:email:${email.toLowerCase()}`, 5, 900);
}

export async function mfaRateLimit(env: Env, request: Request): Promise<void> {
  await checkRateLimit(env, `mfa:${getClientIp(request)}`, 10, 900);
}
