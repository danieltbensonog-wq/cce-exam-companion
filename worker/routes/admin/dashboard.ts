import { json } from '../../lib/http';
import { requireAdmin } from '../../lib/auth';
import type { EnvContext } from '../../types';

export async function handleDashboard({ request, env }: EnvContext): Promise<Response> {
  await requireAdmin(env, request);
  const statsResult = await env.DB.prepare(
    `SELECT
       (SELECT COUNT(*) FROM students) AS students,
       (SELECT COUNT(*) FROM courses) AS courses,
       (SELECT COUNT(*) FROM semesters) AS semesters,
       (SELECT COUNT(*) FROM subjects) AS subjects,
       (SELECT COUNT(*) FROM exam_sessions) AS exam_sessions,
       (SELECT COUNT(*) FROM exam_timetables) AS timetable_records,
       (SELECT COUNT(*) FROM seating_arrangements) AS seating_records,
       (SELECT COUNT(*) FROM exam_timetables WHERE publication_status = 'published') AS published_timetables,
       (SELECT COUNT(*) FROM seating_arrangements WHERE publication_status = 'published') AS published_seating,
       (SELECT COUNT(*) FROM exam_timetables WHERE publication_status = 'unpublished') AS unpublished_timetables,
       (SELECT COUNT(*) FROM seating_arrangements WHERE publication_status = 'unpublished') AS unpublished_seating,
       (SELECT COUNT(*) FROM file_uploads) AS uploads,
       (SELECT COUNT(*) FROM import_records WHERE validation_status IN ('invalid','duplicate','unmatched')) AS flagged_imports`
  ).all<Record<string, number>>();
  const stats = statsResult.results[0] || {};

  const [recentUploads, recentActivity, latestPublication] = await Promise.all([
    env.DB.prepare(
      `SELECT id, file_name, file_type, processing_status, extracted_count, matched_count,
              unmatched_count, duplicate_count, invalid_count, uploaded_at, exam_session_id
         FROM file_uploads ORDER BY uploaded_at DESC LIMIT 8`
    ).all(),
    env.DB.prepare(
      `SELECT a.id, a.action, a.entity_type, a.entity_id, a.created_at, ad.name AS admin_name
         FROM admin_audit_logs a LEFT JOIN admins ad ON ad.id = a.admin_id
        ORDER BY a.created_at DESC LIMIT 8`
    ).all(),
    env.DB.prepare(
      `SELECT pv.exam_session_id, pv.version_number, pv.published_at, es.session_name, es.academic_year
         FROM publication_versions pv JOIN exam_sessions es ON es.id = pv.exam_session_id
        WHERE pv.publication_status = 'published'
        ORDER BY pv.published_at DESC LIMIT 1`
    ).first()
  ]);

  return json({
    stats,
    recentUploads: recentUploads.results,
    recentActivity: recentActivity.results,
    latestPublication: latestPublication || null
  });
}
