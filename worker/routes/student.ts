import { json, checkRateLimit, publicLookupLimit, requireMethod, readJson } from '../lib/http';
import { notFound } from '../lib/errors';
import { registrationNumberSchema, parseOrThrow } from '../lib/validation';
import type { EnvContext } from '../types';

interface LatestPublication {
  id: number;
  exam_session_id: number;
  version_number: number;
  published_at: string | null;
  session_name: string;
  exam_type: string;
  academic_year: string;
}

async function latestPublication(env: EnvContext['env']): Promise<LatestPublication | null> {
  return (
    (await env.DB.prepare(
      `WITH latest AS (
         SELECT exam_session_id, MAX(id) AS version_id
           FROM publication_versions
          GROUP BY exam_session_id
       )
       SELECT pv.id, pv.exam_session_id, pv.version_number, pv.published_at, es.session_name, es.exam_type, es.academic_year
         FROM latest l
         JOIN publication_versions pv ON pv.id = l.version_id
         JOIN exam_sessions es ON es.id = pv.exam_session_id
        WHERE pv.publication_status = 'published' AND es.status = 'published'
        ORDER BY pv.id DESC
        LIMIT 1`
    ).first<LatestPublication>()) || null
  );
}

export async function handleStudentLookup({ request, env }: EnvContext): Promise<Response> {
  requireMethod(request, 'POST');
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const { limit, window } = publicLookupLimit(env);
  await checkRateLimit(env, `public:ip:${ip}`, limit, window);

  const body = await readJson<{ registration_number?: string }>(request);
  const registrationNumber = parseOrThrow(registrationNumberSchema, body.registration_number);
  await checkRateLimit(env, `public:reg:${registrationNumber}`, Math.ceil(limit * 2), window);

  const student = await env.DB.prepare(
    `SELECT s.id, s.registration_number, s.student_name, s.name_public, s.course_id, s.semester_id,
            c.course_name, c.course_code, sem.semester_number, sem.semester_name, sem.academic_year, sem.batch_code
       FROM students s
       JOIN courses c ON c.id = s.course_id
       JOIN semesters sem ON sem.id = s.semester_id
      WHERE s.registration_number = ? AND s.is_active = 1
      LIMIT 1`
  )
    .bind(registrationNumber)
    .first<{
      id: number;
      registration_number: string;
      student_name: string | null;
      name_public: number;
      course_id: number;
      semester_id: number;
      course_name: string;
      course_code: string;
      semester_number: number;
      semester_name: string;
      academic_year: string;
      batch_code: string;
    }>();

  if (!student) notFound('No published examination information is available for that registration number.');

  const publication = await latestPublication(env);
  if (!publication) notFound('Examination information has not been published yet.');

  const [timetable, exceptions, seating] = await Promise.all([
    env.DB.prepare(
      `SELECT t.id, sub.subject_code, sub.subject_name, t.exam_date, t.exam_day,
              t.start_time, t.end_time, t.exam_session
         FROM exam_timetables t
         JOIN subjects sub ON sub.id = t.subject_id
        WHERE t.exam_session_id = ? AND t.course_id = ? AND t.semester_id = ?
          AND t.publication_status = 'published'
        ORDER BY t.exam_date ASC, t.start_time ASC`
    )
      .bind(publication.exam_session_id, student.course_id, student.semester_id)
      .all<{
        id: number;
        subject_code: string;
        subject_name: string;
        exam_date: string;
        exam_day: string | null;
        start_time: string;
        end_time: string;
        exam_session: string;
      }>(),
    env.DB.prepare(
      `SELECT e.id, sub.subject_code, sub.subject_name, e.exam_date, e.exam_day,
              e.start_time, e.end_time, e.exam_session
         FROM exam_timetable_exceptions e
         JOIN subjects sub ON sub.id = e.subject_id
        WHERE e.exam_session_id = ? AND e.student_id = ? AND e.publication_status = 'published'
        ORDER BY e.exam_date ASC, e.start_time ASC`
    )
      .bind(publication.exam_session_id, student.id)
      .all<{
        id: number;
        subject_code: string;
        subject_name: string;
        exam_date: string;
        exam_day: string | null;
        start_time: string;
        end_time: string;
        exam_session: string;
      }>(),
    env.DB.prepare(
      `SELECT block_name, floor_number, room_number, updated_at
         FROM seating_arrangements
        WHERE exam_session_id = ? AND student_id = ? AND publication_status = 'published'
        LIMIT 1`
    )
      .bind(publication.exam_session_id, student.id)
      .first<{ block_name: string; floor_number: string; room_number: string; updated_at: string }>()
  ]);

  const bySubject = new Map<string, (typeof timetable.results)[number]>();
  for (const row of timetable.results) bySubject.set(row.subject_code, row);
  for (const row of exceptions.results) bySubject.set(row.subject_code, row);
  const exams = Array.from(bySubject.values()).sort(
    (a, b) => a.exam_date.localeCompare(b.exam_date) || a.start_time.localeCompare(b.start_time)
  );

  const showName = env.PUBLIC_STUDENT_NAME === 'true' && student.name_public === 1;

  return json({
    student: {
      registrationNumber: student.registration_number,
      name: showName ? student.student_name : null,
      course: student.course_name,
      courseCode: student.course_code,
      batchCode: student.batch_code,
      semesterNumber: student.semester_number,
      semester: student.semester_name,
      academicYear: student.academic_year
    },
    exams,
    seating: seating
      ? { block: seating.block_name, floor: seating.floor_number, room: seating.room_number, updatedAt: seating.updated_at }
      : null,
    publication: {
      id: publication.id,
      version: publication.version_number,
      publishedAt: publication.published_at,
      sessionName: publication.session_name,
      examType: publication.exam_type,
      academicYear: publication.academic_year
    },
    retrievedAt: new Date().toISOString()
  });
}

export async function handlePublicationStatus({ request, env }: EnvContext): Promise<Response> {
  requireMethod(request, 'GET');
  const ip = request.headers.get('CF-Connecting-IP') || request.headers.get('X-Forwarded-For') || 'unknown';
  const { limit, window } = publicLookupLimit(env);
  await checkRateLimit(env, `public:status:${ip}`, limit * 3, window);
  const publication = await latestPublication(env);
  return json({
    publication: publication
      ? {
          id: publication.id,
          version: publication.version_number,
          publishedAt: publication.published_at,
          sessionName: publication.session_name,
          academicYear: publication.academic_year
        }
      : null
  });
}
