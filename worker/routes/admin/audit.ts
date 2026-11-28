import { json } from '../../lib/http';
import { requireAdmin } from '../../lib/auth';
import type { EnvContext } from '../../types';

export async function handleAuditLogs({ request, env, url }: EnvContext): Promise<Response> {
  await requireAdmin(env, request, ['SUPER_ADMIN', 'EXAM_ADMIN']);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 50), 1), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
  const action = url.searchParams.get('action') || '';
  const where = action ? 'WHERE a.action = ?' : '';
  const binds = action ? [action, limit, offset] : [limit, offset];
  const rows = await env.DB.prepare(
    `SELECT a.id, a.action, a.entity_type, a.entity_id, a.details_json, a.ip_address, a.created_at,
            ad.name AS admin_name, ad.email AS admin_email
       FROM admin_audit_logs a LEFT JOIN admins ad ON ad.id = a.admin_id
       ${where}
      ORDER BY a.created_at DESC, a.id DESC LIMIT ? OFFSET ?`
  )
    .bind(...binds)
    .all();
  return json({ items: rows.results, limit, offset });
}
