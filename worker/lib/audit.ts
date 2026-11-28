import { getClientIp } from './http';
import type { Env, SessionContext } from '../types';

export async function audit(
  env: Env,
  session: SessionContext,
  action: string,
  entityType: string,
  entityId?: string | number,
  details?: Record<string, unknown>,
  request?: Request
): Promise<void> {
  await env.DB.prepare(
    `INSERT INTO admin_audit_logs (admin_id, action, entity_type, entity_id, details_json, ip_address)
     VALUES (?, ?, ?, ?, ?, ?)`
  )
    .bind(
      session.admin.id,
      action,
      entityType,
      entityId === undefined ? null : String(entityId),
      details ? JSON.stringify(details) : null,
      request ? getClientIp(request) : null
    )
    .run();
}
