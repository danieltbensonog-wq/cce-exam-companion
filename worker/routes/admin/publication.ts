import { ApiError, badRequest, notFound } from '../../lib/errors';
import { json, readJson } from '../../lib/http';
import { requireAdmin, canManageData } from '../../lib/auth';
import { audit } from '../../lib/audit';
import type { EnvContext } from '../../types';

export async function handlePublication(ctx: EnvContext, action: string): Promise<Response> {
  const { request, env } = ctx;
  const session = await requireAdmin(env, request);

  if (action === 'status' && request.method === 'GET') {
    const { url } = ctx;
    const examSessionId = Number(url.searchParams.get('exam_session_id') || 0);
    const where = examSessionId > 0 ? 'WHERE pv.exam_session_id = ?' : '';
    const binds = examSessionId > 0 ? [examSessionId] : [];
    const versions = await env.DB.prepare(
      `SELECT pv.id, pv.exam_session_id, es.session_name, pv.version_number, pv.publication_status,
              pv.published_at, pv.created_at, ad.name AS published_by_name
         FROM publication_versions pv
         JOIN exam_sessions es ON es.id = pv.exam_session_id
         LEFT JOIN admins ad ON ad.id = pv.published_by
         ${where}
        ORDER BY pv.id DESC LIMIT 50`
    )
      .bind(...binds)
      .all();
    return json({ versions: versions.results });
  }

  if (!canManageData(session.admin.role)) throw new ApiError(403, 'FORBIDDEN', 'Viewers cannot publish information.');

  if (action === 'publish' && request.method === 'POST') {
    const body = await readJson<{ exam_session_id?: number }>(request);
    const examSessionId = Number(body.exam_session_id);
    if (!Number.isSafeInteger(examSessionId) || examSessionId <= 0) badRequest('exam_session_id is required.');
    const examSession = await env.DB.prepare('SELECT id, status FROM exam_sessions WHERE id = ?')
      .bind(examSessionId)
      .first<{ id: number; status: string }>();
    if (!examSession) notFound('Examination session not found.');
    if (examSession.status === 'archived') throw new ApiError(409, 'ARCHIVED', 'Archived sessions cannot be published.');

    const counts = await env.DB.prepare(
      `SELECT
         (SELECT COUNT(*) FROM exam_timetables WHERE exam_session_id = ? AND publication_status = 'unpublished') AS timetables,
         (SELECT COUNT(*) FROM seating_arrangements WHERE exam_session_id = ? AND publication_status = 'unpublished') AS seatings,
         (SELECT COUNT(*) FROM exam_timetable_exceptions WHERE exam_session_id = ? AND publication_status = 'unpublished') AS exceptions`
    )
      .bind(examSessionId, examSessionId, examSessionId)
      .first<{ timetables: number; seatings: number; exceptions: number }>();
    const total = (counts?.timetables || 0) + (counts?.seatings || 0) + (counts?.exceptions || 0);
    if (!total) throw new ApiError(422, 'NOTHING_TO_PUBLISH', 'There are no approved, unpublished records for this session.');

    const versionRow = await env.DB.prepare(
      'SELECT COALESCE(MAX(version_number), 0) AS version FROM publication_versions WHERE exam_session_id = ?'
    )
      .bind(examSessionId)
      .first<{ version: number }>();
    const nextVersion = (versionRow?.version || 0) + 1;
    const now = new Date().toISOString();

    await env.DB.batch([
      env.DB.prepare("UPDATE exam_timetables SET publication_status = 'published', updated_at = ? WHERE exam_session_id = ? AND publication_status = 'unpublished'")
        .bind(now, examSessionId),
      env.DB.prepare("UPDATE seating_arrangements SET publication_status = 'published', updated_at = ? WHERE exam_session_id = ? AND publication_status = 'unpublished'")
        .bind(now, examSessionId),
      env.DB.prepare("UPDATE exam_timetable_exceptions SET publication_status = 'published', updated_at = ? WHERE exam_session_id = ? AND publication_status = 'unpublished'")
        .bind(now, examSessionId),
      env.DB.prepare("UPDATE exam_sessions SET status = 'published', updated_at = ? WHERE id = ?").bind(now, examSessionId),
      env.DB.prepare(
        `INSERT INTO publication_versions (exam_session_id, version_number, publication_status, published_by, published_at)
         VALUES (?, ?, 'published', ?, ?)`
      )
        .bind(examSessionId, nextVersion, session.admin.id, now)
    ]);

    await audit(env, session, 'publish', 'exam_session', examSessionId, { version: nextVersion, records: total }, request);
    return json({ status: 'ok', version: nextVersion, publishedAt: now, records: total });
  }

  if (action === 'unpublish' && request.method === 'POST') {
    const body = await readJson<{ exam_session_id?: number }>(request);
    const examSessionId = Number(body.exam_session_id);
    if (!Number.isSafeInteger(examSessionId) || examSessionId <= 0) badRequest('exam_session_id is required.');
    const examSession = await env.DB.prepare('SELECT id FROM exam_sessions WHERE id = ?').bind(examSessionId).first();
    if (!examSession) notFound('Examination session not found.');
    const versionRow = await env.DB.prepare(
      'SELECT COALESCE(MAX(version_number), 0) AS version FROM publication_versions WHERE exam_session_id = ?'
    )
      .bind(examSessionId)
      .first<{ version: number }>();
    const nextVersion = (versionRow?.version || 0) + 1;
    const now = new Date().toISOString();

    await env.DB.batch([
      env.DB.prepare("UPDATE exam_timetables SET publication_status = 'unpublished', updated_at = ? WHERE exam_session_id = ? AND publication_status = 'published'")
        .bind(now, examSessionId),
      env.DB.prepare("UPDATE seating_arrangements SET publication_status = 'unpublished', updated_at = ? WHERE exam_session_id = ? AND publication_status = 'published'")
        .bind(now, examSessionId),
      env.DB.prepare("UPDATE exam_timetable_exceptions SET publication_status = 'unpublished', updated_at = ? WHERE exam_session_id = ? AND publication_status = 'published'")
        .bind(now, examSessionId),
      env.DB.prepare("UPDATE exam_sessions SET status = 'active', updated_at = ? WHERE id = ?").bind(now, examSessionId),
      env.DB.prepare(
        `INSERT INTO publication_versions (exam_session_id, version_number, publication_status, published_by, published_at)
         VALUES (?, ?, 'unpublished', ?, ?)`
      )
        .bind(examSessionId, nextVersion, session.admin.id, now)
    ]);
    await audit(env, session, 'unpublish', 'exam_session', examSessionId, { version: nextVersion }, request);
    return json({ status: 'ok', version: nextVersion, publishedAt: now });
  }

  throw new ApiError(404, 'NOT_FOUND', 'Unknown publication endpoint.');
}
