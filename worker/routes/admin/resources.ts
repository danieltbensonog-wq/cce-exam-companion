import { ApiError, badRequest, notFound, forbidden } from '../../lib/errors';
import { json, readJson } from '../../lib/http';
import { canManageData, requireAdmin } from '../../lib/auth';
import {
  courseSchema,
  semesterSchema,
  studentSchema,
  subjectSchema,
  examSessionSchema,
  timetableSchema,
  seatingSchema,
  parseOrThrow,
  positiveId
} from '../../lib/validation';
import { audit } from '../../lib/audit';
import type { EnvContext } from '../../types';
import type { z } from 'zod';

type ResourceName = 'courses' | 'semesters' | 'students' | 'subjects' | 'sessions' | 'timetables' | 'seatings';

interface ResourceConfig {
  table: string;
  alias: string;
  schema: z.ZodObject<z.ZodRawShape>;
  select: string;
  order: string;
  searchColumns: string[];
  softDelete?: boolean;
}

const configs: Record<ResourceName, ResourceConfig> = {
  courses: {
    table: 'courses',
    alias: 'courses',
    schema: courseSchema,
    select: 'SELECT id, course_name, course_code, description, is_active, created_at, updated_at FROM courses',
    order: 'id DESC',
    searchColumns: ['course_name', 'course_code'],
    softDelete: true
  },
  semesters: {
    table: 'semesters',
    alias: 's',
    schema: semesterSchema,
    select: `SELECT s.id, s.course_id, c.course_code, c.course_name, s.semester_number, s.semester_name,
                    s.academic_year, s.batch_code, s.is_active, s.created_at, s.updated_at
               FROM semesters s JOIN courses c ON c.id = s.course_id`,
    order: 's.id DESC',
    searchColumns: ['s.semester_name', 's.academic_year', 's.batch_code', 'c.course_code'],
    softDelete: true
  },
  students: {
    table: 'students',
    alias: 'st',
    schema: studentSchema,
    select: `SELECT st.id, st.registration_number, st.student_name, st.name_public, st.course_id, st.semester_id,
                    c.course_code, c.course_name, sem.semester_name, sem.academic_year,
                    st.is_active, st.created_at, st.updated_at
               FROM students st
               JOIN courses c ON c.id = st.course_id
               JOIN semesters sem ON sem.id = st.semester_id`,
    order: 'st.id DESC',
    searchColumns: ['st.registration_number', 'st.student_name'],
    softDelete: true
  },
  subjects: {
    table: 'subjects',
    alias: 'su',
    schema: subjectSchema,
    select: `SELECT su.id, su.subject_code, su.subject_name, su.course_id, su.semester_id,
                    c.course_code, c.course_name, sem.semester_name, sem.academic_year,
                    su.is_active, su.created_at, su.updated_at
               FROM subjects su
               JOIN courses c ON c.id = su.course_id
               JOIN semesters sem ON sem.id = su.semester_id`,
    order: 'su.id DESC',
    searchColumns: ['su.subject_code', 'su.subject_name', 'c.course_code'],
    softDelete: true
  },
  sessions: {
    table: 'exam_sessions',
    alias: 'es',
    schema: examSessionSchema,
    select: `SELECT es.id, es.session_name, es.academic_year, es.exam_type, es.start_date, es.end_date,
                    es.status, es.created_at, es.updated_at,
                    (SELECT COUNT(*) FROM publication_versions pv WHERE pv.exam_session_id = es.id AND pv.publication_status = 'published') AS publication_version
               FROM exam_sessions es`,
    order: 'es.id DESC',
    searchColumns: ['es.session_name', 'es.academic_year', 'es.exam_type']
  },
  timetables: {
    table: 'exam_timetables',
    alias: 't',
    schema: timetableSchema,
    select: `SELECT t.id, t.exam_session_id, es.session_name, t.course_id, c.course_code,
                    t.semester_id, sem.semester_name, sem.batch_code, t.subject_id, su.subject_code, su.subject_name,
                    t.exam_date, t.exam_day, t.start_time, t.end_time, t.exam_session,
                    t.publication_status, t.source_upload_id, t.updated_at
               FROM exam_timetables t
               JOIN exam_sessions es ON es.id = t.exam_session_id
               JOIN courses c ON c.id = t.course_id
               JOIN semesters sem ON sem.id = t.semester_id
               JOIN subjects su ON su.id = t.subject_id`,
    order: 't.exam_date DESC, t.id DESC',
    searchColumns: ['su.subject_name', 'su.subject_code', 'c.course_code', 'sem.batch_code']
  },
  seatings: {
    table: 'seating_arrangements',
    alias: 'sa',
    schema: seatingSchema,
    select: `SELECT sa.id, sa.exam_session_id, es.session_name, sa.student_id, st.registration_number,
                    c.course_code, sem.semester_name, sem.batch_code, sa.block_name, sa.floor_number, sa.room_number,
                    sa.publication_status, sa.source_upload_id, sa.updated_at
               FROM seating_arrangements sa
               JOIN exam_sessions es ON es.id = sa.exam_session_id
               JOIN students st ON st.id = sa.student_id
               JOIN courses c ON c.id = st.course_id
               JOIN semesters sem ON sem.id = st.semester_id`,
    order: 'sa.id DESC',
    searchColumns: ['st.registration_number', 'sem.batch_code', 'sa.block_name', 'sa.room_number']
  }
};

function configFor(resource: string): ResourceConfig {
  if (!(resource in configs)) throw new ApiError(404, 'NOT_FOUND', 'Unknown resource.');
  return configs[resource as ResourceName];
}

function normalize(value: unknown): unknown {
  if (typeof value === 'boolean') return value ? 1 : 0;
  if (value === null || value === undefined) return null;
  return value;
}

export async function handleResource(ctx: EnvContext, resource: string, idText?: string): Promise<Response> {
  const { request, env, url } = ctx;
  const config = configFor(resource);
  const session = await requireAdmin(env, request);

  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 30), 1), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
  const search = (url.searchParams.get('q') || '').trim();
  const sessionFilter = Number(url.searchParams.get('exam_session_id') || 0);

  if (!idText && request.method === 'GET') {
    const where: string[] = [];
    const binds: unknown[] = [];
    if (search && config.searchColumns.length) {
      where.push(`(${config.searchColumns.map((column) => `LOWER(${column}) LIKE ?`).join(' OR ')})`);
      binds.push(`%${search.toLowerCase()}%`);
    }
    if (sessionFilter > 0 && (resource === 'timetables' || resource === 'seatings')) {
      where.push(`${resource === 'timetables' ? 't' : 'sa'}.exam_session_id = ?`);
      binds.push(sessionFilter);
    }
    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    const [rows, count] = await Promise.all([
      env.DB.prepare(`${config.select}${whereSql} ORDER BY ${config.order} LIMIT ? OFFSET ?`)
        .bind(...binds, limit, offset)
        .all(),
      env.DB.prepare(`SELECT COUNT(*) AS total FROM (${config.select}${whereSql})`).bind(...binds).first<{ total: number }>()
    ]);
    return json({ items: rows.results, total: count?.total || 0, limit, offset });
  }

  const id = idText ? positiveId(idText) : 0;

  if (idText && request.method === 'GET') {
    const row = await env.DB.prepare(`${config.select} WHERE ${config.alias}.id = ? LIMIT 1`).bind(id).first();
    if (!row) notFound();
    return json({ item: row });
  }

  if (!canManageData(session.admin.role)) forbidden('Viewers have read-only access.');

  if (!idText && request.method === 'POST') {
    const body = await parseOrThrow(config.schema, await readJson(request));
    const entries = Object.entries(body).map(([key, value]) => [key, normalize(value)] as const);
    const columns = entries.map(([key]) => key);
    const placeholders = entries.map(() => '?');
    const result = await env.DB.prepare(
      `INSERT INTO ${config.table} (${columns.join(', ')}) VALUES (${placeholders.join(', ')})`
    )
      .bind(...entries.map(([, value]) => value))
      .run();
    await audit(env, session, 'create', resource, result.meta.last_row_id, body, request);
    return json({ id: result.meta.last_row_id }, 201);
  }

  if (idText && request.method === 'PATCH') {
    const existing = await env.DB.prepare(`SELECT id FROM ${config.table} WHERE id = ?`).bind(id).first();
    if (!existing) notFound();
    const schema = config.schema.partial();
    const body = await parseOrThrow(schema, await readJson(request));
    const entries = Object.entries(body).map(([key, value]) => [key, normalize(value)] as const);
    if (!entries.length) badRequest('No fields to update.');
    await env.DB.prepare(`UPDATE ${config.table} SET ${entries.map(([key]) => `${key} = ?`).join(', ')}, updated_at = ? WHERE id = ?`)
      .bind(...entries.map(([, value]) => value), new Date().toISOString(), id)
      .run();
    await audit(env, session, 'update', resource, id, body, request);
    return json({ status: 'ok' });
  }

  if (idText && request.method === 'DELETE') {
    const exists = await env.DB.prepare(`SELECT id FROM ${config.table} WHERE id = ?`).bind(id).first();
    if (!exists) notFound();
    if (config.softDelete) {
      await env.DB.prepare(`UPDATE ${config.table} SET is_active = 0, updated_at = ? WHERE id = ?`)
        .bind(new Date().toISOString(), id)
        .run();
    } else {
      await env.DB.prepare(`DELETE FROM ${config.table} WHERE id = ?`).bind(id).run();
    }
    await audit(env, session, config.softDelete ? 'deactivate' : 'delete', resource, id, undefined, request);
    return json({ status: 'ok' });
  }

  throw new ApiError(405, 'METHOD_NOT_ALLOWED', 'Method not allowed for this resource.');
}
