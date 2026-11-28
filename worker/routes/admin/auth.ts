import { ApiError, unauthorized, badRequest } from '../../lib/errors';
import { json, readJson } from '../../lib/http';
import {
  hashPassword,
  randomToken,
  sha256Hex,
  generateMfaSecret,
  otpAuthUri,
  verifyTotp,
  encryptSecret,
  decryptSecret
} from '../../lib/crypto';
import {
  SESSION_COOKIE,
  CSRF_COOKIE,
  createSession,
  revokeSession,
  requireAdmin,
  mfaRateLimit
} from '../../lib/auth';
import { googleCallback, googleStart } from '../../lib/google';
import { emailSchema, parseOrThrow } from '../../lib/validation';
import { audit } from '../../lib/audit';
import type { AdminRole, EnvContext } from '../../types';

export async function handleAdminAuth(ctx: EnvContext, action: string): Promise<Response> {
  const { request, env } = ctx;

  if (action === 'google/start') return googleStart(ctx);
  if (action === 'google/callback') return googleCallback(ctx);

  if (action === 'login') {
    throw new ApiError(410, 'PASSWORD_LOGIN_DISABLED', 'Password sign-in is disabled. Use Google Sign-In.');
  }

  if (action === 'password-reset/request' || action === 'password-reset/confirm') {
    throw new ApiError(410, 'PASSWORD_RESET_DISABLED', 'Password reset is disabled. Staff sign in with Google.');
  }

  if (action === 'password') {
    throw new ApiError(410, 'PASSWORD_DISABLED', 'Staff accounts do not use passwords. Sign in with Google.');
  }

  if (action === 'mfa-verify' && request.method === 'POST') {
    const body = await readJson<{ challenge?: string; code?: string }>(request);
    if (!body.challenge || !body.code) badRequest('Challenge and code are required.');
    await mfaRateLimit(env, request);
    const hash = await sha256Hex(body.challenge);
    const row = await env.DB.prepare(
      `SELECT c.id, c.admin_id, c.expires_at, c.failed_attempts, a.email, a.mfa_secret_encrypted, a.is_active
         FROM admin_mfa_challenges c JOIN admins a ON a.id = c.admin_id
        WHERE c.challenge_hash = ?`
    )
      .bind(hash)
      .first<{
        id: number;
        admin_id: number;
        expires_at: string;
        failed_attempts: number;
        email: string;
        mfa_secret_encrypted: string | null;
        is_active: number;
      }>();
    if (!row || new Date(row.expires_at).getTime() <= Date.now() || row.failed_attempts >= 5 || row.is_active !== 1) {
      unauthorized('MFA challenge is invalid or expired. Please sign in again.');
    }

    let valid = false;
    if (/^\d{6}$/.test(body.code)) {
      if (!row.mfa_secret_encrypted) unauthorized('MFA is not configured.');
      const secret = await decryptSecret(row.mfa_secret_encrypted, env.MFA_ENCRYPTION_KEY);
      valid = await verifyTotp(secret, body.code);
    } else {
      const codeHash = await sha256Hex(body.code.trim().toUpperCase());
      const recovery = await env.DB.prepare(
        'SELECT id FROM admin_recovery_codes WHERE admin_id = ? AND code_hash = ? AND used_at IS NULL'
      )
        .bind(row.admin_id, codeHash)
        .first<{ id: number }>();
      if (recovery) {
        await env.DB.prepare('UPDATE admin_recovery_codes SET used_at = ? WHERE id = ?')
          .bind(new Date().toISOString(), recovery.id)
          .run();
        valid = true;
      }
    }

    if (!valid) {
      await env.DB.prepare('UPDATE admin_mfa_challenges SET failed_attempts = failed_attempts + 1 WHERE id = ?')
        .bind(row.id)
        .run();
      unauthorized('Invalid verification code.');
    }

    await env.DB.prepare('DELETE FROM admin_mfa_challenges WHERE id = ?').bind(row.id).run();
    await env.DB.prepare('UPDATE admins SET last_login_at = ? WHERE id = ?')
      .bind(new Date().toISOString(), row.admin_id)
      .run();
    const { headers, csrfToken } = await createSession(env, row.admin_id);
    const admin = await env.DB.prepare('SELECT id, name, email, role FROM admins WHERE id = ?')
      .bind(row.admin_id)
      .first<{ id: number; name: string; email: string; role: string }>();
    return json({ status: 'ok', admin: publicAdmin(admin!), csrfToken }, 200, headers);
  }

  if (action === 'logout' && request.method === 'POST') {
    await revokeSession(env, request);
    const headers = new Headers();
    headers.append('Set-Cookie', `${SESSION_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
    headers.append('Set-Cookie', `${CSRF_COOKIE}=; HttpOnly; Secure; SameSite=Strict; Path=/; Max-Age=0`);
    return json({ status: 'ok' }, 200, headers);
  }

  if (action === 'me' && request.method === 'GET') {
    const session = await requireAdmin(env, request);
    return json({ admin: session.admin });
  }

  if (action === 'mfa-setup' && request.method === 'GET') {
    const session = await requireAdmin(env, request);
    const secret = generateMfaSecret();
    return json({ secret, otpauthUri: otpAuthUri(session.admin.email, secret) });
  }

  if (action === 'mfa-enable' && request.method === 'POST') {
    const session = await requireAdmin(env, request);
    const body = await readJson<{ secret?: string; code?: string }>(request);
    if (!body.secret || !body.code) badRequest('Secret and verification code are required.');
    if (!(await verifyTotp(body.secret, body.code))) badRequest('That verification code is not valid.');
    const encrypted = await encryptSecret(body.secret, env.MFA_ENCRYPTION_KEY);
    const codes = Array.from({ length: 8 }, () => randomToken(6).replace(/[^A-Za-z0-9]/g, '').slice(0, 8).toUpperCase());
    const now = new Date().toISOString();
    const statements = [
      env.DB.prepare('UPDATE admins SET mfa_enabled = 1, mfa_secret_encrypted = ?, updated_at = ? WHERE id = ?').bind(
        encrypted,
        now,
        session.admin.id
      )
    ];
    for (const code of codes) {
      statements.push(
        env.DB.prepare('INSERT INTO admin_recovery_codes (admin_id, code_hash) VALUES (?, ?)').bind(
          session.admin.id,
          await sha256Hex(code)
        )
      );
    }
    await env.DB.batch(statements);
    await audit(env, session, 'mfa_enable', 'admin', session.admin.id, undefined, request);
    return json({ status: 'ok', recoveryCodes: codes });
  }

  if (action === 'mfa-disable' && request.method === 'POST') {
    const session = await requireAdmin(env, request);
    const body = await readJson<{ code?: string }>(request);
    const admin = await env.DB.prepare('SELECT mfa_secret_encrypted FROM admins WHERE id = ?')
      .bind(session.admin.id)
      .first<{ mfa_secret_encrypted: string | null }>();
    if (!admin?.mfa_secret_encrypted) badRequest('MFA is not enabled.');
    const secret = await decryptSecret(admin.mfa_secret_encrypted, env.MFA_ENCRYPTION_KEY);
    if (!(await verifyTotp(secret, String(body.code || '')))) badRequest('That verification code is not valid.');
    await env.DB.batch([
      env.DB.prepare('UPDATE admins SET mfa_enabled = 0, mfa_secret_encrypted = NULL, updated_at = ? WHERE id = ?').bind(
        new Date().toISOString(),
        session.admin.id
      ),
      env.DB.prepare('DELETE FROM admin_recovery_codes WHERE admin_id = ?').bind(session.admin.id)
    ]);
    await audit(env, session, 'mfa_disable', 'admin', session.admin.id, undefined, request);
    return json({ status: 'ok' });
  }

  if (action === 'admins' && request.method === 'GET') {
    await requireAdmin(env, request, ['SUPER_ADMIN']);
    const rows = await env.DB.prepare(
      'SELECT id, name, email, role, mfa_enabled, is_active, last_login_at, created_at FROM admins ORDER BY id'
    ).all();
    return json({ admins: rows.results });
  }

  if (action === 'admins' && request.method === 'POST') {
    const session = await requireAdmin(env, request, ['SUPER_ADMIN']);
    const body = await readJson<{ name?: string; email?: string; role?: string }>(request);
    const email = parseOrThrow(emailSchema, body.email);
    const name = String(body.name || '').trim();
    const role = body.role;
    if (!name || !['SUPER_ADMIN', 'EXAM_ADMIN', 'VIEWER'].includes(String(role))) badRequest('Name and a valid role are required.');
    try {
      const result = await env.DB.prepare(
        'INSERT INTO admins (name, email, password_hash, role) VALUES (?, ?, ?, ?)'
      )
        .bind(name, email, await hashPassword(randomToken(64)), role)
        .run();
      await audit(env, session, 'create', 'admin', result.meta.last_row_id, { email, role }, request);
      return json({ id: result.meta.last_row_id }, 201);
    } catch (error) {
      if (String(error).includes('UNIQUE')) throw new ApiError(409, 'DUPLICATE', 'An admin with that email already exists.');
      throw error;
    }
  }

  throw new ApiError(404, 'NOT_FOUND', 'Unknown authentication endpoint.');
}

function publicAdmin(admin: { id: number; name: string; email: string; role: string }) {
  return { id: admin.id, name: admin.name, email: admin.email, role: admin.role };
}
