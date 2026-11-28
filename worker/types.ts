export interface Env {
  DB: D1Database;
  SESSION_TTL_SECONDS?: string;
  PUBLIC_STUDENT_NAME?: string;
  MAX_UPLOAD_BYTES?: string;
  MFA_ENCRYPTION_KEY?: string;
  OCR_ENDPOINT?: string;
  OCR_API_KEY?: string;
  EMAIL_WEBHOOK_ENDPOINT?: string;
  EMAIL_WEBHOOK_KEY?: string;
  ALLOW_DEV_RESET_TOKEN?: string;
  GOOGLE_CLIENT_ID?: string;
  GOOGLE_CLIENT_SECRET?: string;
  GOOGLE_ALLOWED_DOMAIN?: string;
  ALLOWED_ORIGIN?: string;
  PUBLIC_LOOKUP_LIMIT?: string;
  PUBLIC_LOOKUP_WINDOW_SECONDS?: string;
}

export type AdminRole = 'SUPER_ADMIN' | 'EXAM_ADMIN' | 'VIEWER';

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: AdminRole;
  mfa_enabled: number;
  is_active: number;
  last_login_at: string | null;
}

export interface SessionContext {
  admin: AdminUser;
  sessionId: number;
  csrfToken: string;
}

export interface EnvContext {
  request: Request;
  env: Env;
  url: URL;
  ctx: ExecutionContext;
}

export type D1Row = Record<string, unknown>;
