import { ApiError, badRequest, notFound } from '../../lib/errors';
import { json, readJson } from '../../lib/http';
import { requireAdmin, canManageData } from '../../lib/auth';
import { positiveId } from '../../lib/validation';
import { audit } from '../../lib/audit';
import { extractPdfText } from '../../lib/pdf';
import { parseSeatingTable, parseSeatingText, parseTimetableText } from '../../lib/extract';
import { batchCodeFromRegistration, courseCodeFromRegistration, normalizeBatchCode } from '../../../shared/batch';
import type { EnvContext, SessionContext } from '../../types';

interface UploadRow {
  id: number;
  file_name: string;
  file_type: 'timetable' | 'seating';
  sha256: string;
  file_size: number;
  total_pages: number | null;
  processing_status: string;
  exam_session_id: number;
  uploaded_by: number;
  error_message: string | null;
}

interface ProcessResult {
  uploadId: number;
  source: 'text' | 'ocr';
  totalPages: number;
  extracted: number;
  counts: Record<string, number>;
  message: string;
}

export async function handleUpload(ctx: EnvContext): Promise<Response> {
  const { request, env } = ctx;
  const session = await requireAdmin(env, request);
  if (!canManageData(session.admin.role)) throw new ApiError(403, 'FORBIDDEN', 'Viewers cannot upload files.');

  if (!request.headers.get('Content-Type')?.includes('multipart/form-data')) badRequest('Upload the PDF as multipart/form-data.');
  const form = await request.formData();
  const file = form.get('file');
  if (!file || typeof (file as File).arrayBuffer !== 'function') badRequest('A PDF file is required.');
  const pdfFile = file as File;
  const fileType = String(form.get('file_type') || '');
  if (!['timetable', 'seating'].includes(fileType)) badRequest('file_type must be timetable or seating.');
  const examSessionId = positiveId(String(form.get('exam_session_id') || ''));

  const maxBytes = Number(env.MAX_UPLOAD_BYTES || 15_728_640);
  if (pdfFile.size < 100 || pdfFile.size > maxBytes) badRequest(`PDF must be between 100 bytes and ${Math.round(maxBytes / 1024 / 1024)} MB.`);

  const head = new Uint8Array(await pdfFile.slice(0, 5).arrayBuffer());
  const signature = String.fromCharCode(...head);
  if (signature !== '%PDF-') badRequest('The uploaded file is not a valid PDF.');

  const bytes = new Uint8Array(await pdfFile.arrayBuffer());
  const digest = await crypto.subtle.digest('SHA-256', bytes as BufferSource);
  let hex = '';
  for (const byte of new Uint8Array(digest)) hex += byte.toString(16).padStart(2, '0');

  const examSession = await env.DB.prepare('SELECT id FROM exam_sessions WHERE id = ?').bind(examSessionId).first();
  if (!examSession) notFound('Examination session not found.');

  // No PDF bytes are persisted. Only metadata and extracted/reviewed records live in D1.
  const result = await env.DB.prepare(
    `INSERT INTO file_uploads (file_name, file_type, sha256, file_size, mime_type, exam_session_id, uploaded_by, processing_status)
     VALUES (?, ?, ?, ?, ?, ?, ?, 'processing')`
  )
    .bind(pdfFile.name.slice(0, 255), fileType, hex, pdfFile.size, 'application/pdf', examSessionId, session.admin.id)
    .run();

  const uploadId = Number(result.meta.last_row_id);
  await audit(env, session, 'upload', 'file_upload', uploadId, { fileType, examSessionId, sha256: hex }, request);

  const processed = await processUpload(
    ctx,
    session,
    uploadId,
    bytes,
    pdfFile.name,
    fileType as 'timetable' | 'seating',
    examSessionId
  );

  return json(
    {
      upload: {
        id: uploadId,
        file_name: pdfFile.name,
        file_type: fileType,
        file_size: pdfFile.size,
        exam_session_id: examSessionId,
        processing_status: 'extracted'
      },
      ...processed
    },
    201
  );
}

async function processUpload(
  ctx: EnvContext,
  session: SessionContext,
  id: number,
  bytes: Uint8Array,
  fileName: string,
  fileType: 'timetable' | 'seating',
  examSessionId: number
): Promise<ProcessResult> {
  const { request, env } = ctx;

  let extraction;
  try {
    extraction = await extractPdfText(bytes, env, fileName);
  } catch (error) {
    const message = error instanceof ApiError ? error.message : 'PDF text extraction failed.';
    await markFailed(env, id, message);
    throw error;
  }

  const examSession = await env.DB.prepare('SELECT id, academic_year FROM exam_sessions WHERE id = ?')
    .bind(examSessionId)
    .first<{ id: number; academic_year: string }>();
  if (!examSession) {
    await markFailed(env, id, 'Examination session not found.');
    notFound('Examination session not found.');
  }

  let records: Array<Record<string, unknown>> = [];
  if (fileType === 'timetable') {
    const courses = await env.DB.prepare('SELECT id, course_code FROM courses WHERE is_active = 1').all<{ id: number; course_code: string }>();
    const semesters = await env.DB.prepare(
      'SELECT id, course_id, semester_number, academic_year, batch_code FROM semesters WHERE is_active = 1'
    ).all<{ id: number; course_id: number; semester_number: number; academic_year: string; batch_code: string }>();
    const subjects = await env.DB.prepare(
      'SELECT id, course_id, semester_id, subject_code FROM subjects WHERE is_active = 1'
    ).all<{ id: number; course_id: number; semester_id: number; subject_code: string }>();
    const existing = await env.DB.prepare(
      'SELECT course_id, semester_id, subject_id FROM exam_timetables WHERE exam_session_id = ?'
    )
      .bind(examSessionId)
      .all<{ course_id: number; semester_id: number; subject_id: number }>();

    const seen = new Set<string>();
    const candidates = parseTimetableText(extraction.pages.map((page) => page.text).join('\n'), courses.results.map((c) => c.course_code));
    for (const candidate of candidates) {
      const errors: string[] = [];
      const course = candidate.courseCode
        ? courses.results.find((c) => c.course_code.toUpperCase() === candidate.courseCode)
        : undefined;
      if (!course) errors.push('Course could not be matched.');

      const batchCode = normalizeBatchCode(candidate.batchCode) || (course ? normalizeBatchCode(course.course_code) : null);
      if (!batchCode) errors.push('Batch / specialization could not be matched.');
      const semesterNumber = candidate.semesterNumber || 1;

      const semester = course && batchCode
        ? semesters.results.find(
            (s) => s.course_id === course.id && s.semester_number === semesterNumber
              && s.academic_year === examSession.academic_year && s.batch_code === batchCode
          )
        : undefined;
      if (!semester) errors.push(`Semester could not be matched for batch ${batchCode || '?'}.`);

      const subject = semester
        ? subjects.results.find(
            (s) => s.course_id === course!.id && s.semester_id === semester.id && s.subject_code.toUpperCase() === candidate.subjectCode
          )
        : undefined;
      if (!subject) errors.push('Subject could not be matched. Create the subject before approving.');

      if (!candidate.examDate) errors.push('Examination date is missing or invalid.');
      if (!candidate.startTime || !candidate.endTime) errors.push('Start/end time is missing or invalid.');
      if (!candidate.examSession) errors.push('Examination session is missing.');

      const key = `${course?.id || '?'}:${batchCode || '?'}:${semester?.id || '?'}:${subject?.id || candidate.subjectCode}:${candidate.examDate || '?'}`;
      const duplicate = seen.has(key) || (course && semester && subject
        ? existing.results.some((row) => row.course_id === course.id && row.semester_id === semester.id && row.subject_id === subject.id)
        : false);
      seen.add(key);

      const status = errors.some((error) => error.includes('missing') || error.includes('invalid'))
        ? 'invalid'
        : errors.length || !course || !semester || !subject
          ? 'unmatched'
          : duplicate
            ? 'duplicate'
            : 'valid';

      records.push({
        upload_id: id,
        record_type: 'timetable',
        page_number: 1,
        source_line: candidate.sourceLine,
        extracted_data_json: JSON.stringify(candidate),
        corrected_data_json: JSON.stringify({
          exam_session_id: examSessionId,
          course_id: course?.id || null,
          batch_code: batchCode,
          semester_id: semester?.id || null,
          subject_id: subject?.id || null,
          subject_code: candidate.subjectCode,
          subject_name: candidate.subjectName,
          exam_date: candidate.examDate,
          exam_day: candidate.examDay,
          start_time: candidate.startTime,
          end_time: candidate.endTime,
          exam_session: candidate.examSession
        }),
        validation_status: status,
        validation_errors: errors.length ? JSON.stringify(errors) : null,
        matched_subject_id: subject?.id || null
      });
    }
  } else {
    const hasLayout = extraction.source === 'text' && extraction.pages.some((page) => page.items.length > 0);
    const allText = extraction.pages.map((page) => page.text).join('\n');
    const tableCandidates = hasLayout ? parseSeatingTable(extraction.pages) : [];
    const candidates = tableCandidates.length ? tableCandidates : parseSeatingText(allText);
    await ensureStudentsFromSeating(env, candidates, examSession.academic_year);

    const students = await env.DB.prepare('SELECT id, registration_number FROM students').all<{ id: number; registration_number: string }>();
    const existing = await env.DB.prepare('SELECT student_id FROM seating_arrangements WHERE exam_session_id = ?')
      .bind(examSessionId)
      .all<{ student_id: number }>();
    const seen = new Set<number>();
    for (const candidate of candidates) {
      const student = students.results.find((row) => row.registration_number.toUpperCase() === candidate.registrationNumber);
      const errors: string[] = [];
      const ktuValid = candidate.registrationValidation.valid;
      if (!ktuValid) errors.push(`Invalid KTU registration number: ${candidate.registrationValidation.error || 'format check failed'}.`);
      if (!student) errors.push('Registration number does not match a student record.');
      if (!candidate.blockName || candidate.blockName === 'UNKNOWN') errors.push('Block name is missing.');
      if (!candidate.roomNumber || candidate.roomNumber === 'UNKNOWN') errors.push('Room number is missing.');
      const duplicate = student ? seen.has(student.id) : false;
      if (student) seen.add(student.id);
      const status = !ktuValid ? 'invalid' : !student ? 'unmatched' : errors.length ? 'invalid' : duplicate ? 'duplicate' : 'valid';
      records.push({
        upload_id: id,
        record_type: 'seating',
        page_number: candidate.pageNumber || 1,
        source_line: candidate.sourceLine,
        extracted_data_json: JSON.stringify(candidate),
        corrected_data_json: JSON.stringify({
          exam_session_id: examSessionId,
          exam_session: candidate.examSession,
          student_id: student?.id || null,
          registration_number: candidate.registrationNumber,
          batch_label: candidate.batchLabel,
          batch_code: candidate.batchCode,
          course_code: candidate.courseCode,
          department_name: candidate.departmentName,
          block_name: candidate.blockName,
          floor_number: candidate.floorNumber,
          room_number: candidate.roomNumber
        }),
        validation_status: status,
        validation_errors: errors.length ? JSON.stringify(errors) : null,
        matched_student_id: student?.id || null
      });
    }
  }

  if (!records.length) {
    await markFailed(env, id, 'No examination records could be detected. Check the PDF layout or correct records manually.');
    throw new ApiError(
      422,
      'NO_RECORDS',
      'No examination records could be detected. Check the PDF layout or add records manually.'
    );
  }

  const columns = Object.keys(records[0]);
  const statements = records.map((record) =>
    env.DB.prepare(
      `INSERT INTO import_records (${columns.join(', ')}) VALUES (${columns.map(() => '?').join(', ')})`
    ).bind(...columns.map((column) => record[column]))
  );
  await env.DB.batch(statements);

  const counts = records.reduce<Record<string, number>>((acc, record) => {
    const status = String(record.validation_status);
    acc[status] = (acc[status] || 0) + 1;
    return acc;
  }, {});
  const valid = counts.valid || 0;
  const review = records.length - valid;
  await env.DB.prepare(
    `UPDATE file_uploads
        SET processing_status = ?, total_pages = ?, extracted_count = ?, matched_count = ?, unmatched_count = ?,
            duplicate_count = ?, invalid_count = ?, manual_review_count = ?, processed_at = ?, error_message = NULL
      WHERE id = ?`
  )
    .bind(
      review > 0 ? 'needs_review' : 'extracted',
      extraction.pages.length,
      records.length,
      valid,
      counts.unmatched || 0,
      counts.duplicate || 0,
      counts.invalid || 0,
      review,
      new Date().toISOString(),
      id
    )
    .run();
  await audit(env, session, 'process', 'file_upload', id, { source: extraction.source, records: records.length }, request);
  return {
    uploadId: id,
    source: extraction.source,
    totalPages: extraction.pages.length,
    extracted: records.length,
    counts,
    message: review > 0 ? 'Extraction complete. Review flagged records before approval.' : 'Extraction complete. Review and approve the records.'
  };
}

interface SeatingStudentSource {
  registrationNumber: string;
  batchCode: string | null;
  batchLabel: string | null;
  departmentName: string | null;
  registrationValidation: { valid: boolean };
}

async function ensureStudentsFromSeating(
  env: EnvContext['env'],
  candidates: SeatingStudentSource[],
  academicYear: string
): Promise<void> {
  const known = new Set(
    (await env.DB.prepare('SELECT registration_number FROM students').all<{ registration_number: string }>())
      .results.map((row) => row.registration_number.toUpperCase())
  );
  const statements: D1PreparedStatement[] = [];

  for (const candidate of candidates) {
    const registration = candidate.registrationNumber;
    if (!candidate.registrationValidation.valid || known.has(registration)) continue;

    const courseCode = courseCodeFromRegistration(registration);
    const batchCode = normalizeBatchCode(candidate.batchCode)
      || normalizeBatchCode(candidate.batchLabel)
      || batchCodeFromRegistration(registration)
      || (courseCode ? normalizeBatchCode(courseCode) : null);
    if (!courseCode || !batchCode) continue;

    known.add(registration);
    const semesterNumber = 1;
    const semesterName = `${batchCode} Semester ${semesterNumber}`.slice(0, 40);

    statements.push(
      env.DB.prepare('INSERT OR IGNORE INTO courses (course_name, course_code, is_active) VALUES (?, ?, 1)')
        .bind(candidate.departmentName || courseCode, courseCode)
    );
    statements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO semesters (course_id, semester_number, semester_name, academic_year, batch_code, is_active)
         SELECT id, ?, ?, ?, ?, 1 FROM courses WHERE course_code = ? COLLATE NOCASE`
      ).bind(semesterNumber, semesterName, academicYear, batchCode, courseCode)
    );
    statements.push(
      env.DB.prepare(
        `INSERT OR IGNORE INTO students (registration_number, course_id, semester_id, is_active)
         SELECT ?, c.id, s.id, 1 FROM courses c JOIN semesters s ON s.course_id = c.id
          WHERE c.course_code = ? COLLATE NOCASE AND s.semester_number = ?
            AND s.academic_year = ? AND s.batch_code = ?`
      ).bind(registration, courseCode, semesterNumber, academicYear, batchCode)
    );
  }

  if (statements.length) await env.DB.batch(statements);
}

async function markFailed(env: EnvContext['env'], id: number, message: string): Promise<void> {
  await env.DB.prepare("UPDATE file_uploads SET processing_status = 'failed', error_message = ?, processed_at = ? WHERE id = ?")
    .bind(message.slice(0, 500), new Date().toISOString(), id)
    .run();
}

export async function handleUploadsList({ request, env, url }: EnvContext): Promise<Response> {
  await requireAdmin(env, request);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 30), 1), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
  const sessionFilter = Number(url.searchParams.get('exam_session_id') || 0);
  const where = sessionFilter > 0 ? 'WHERE exam_session_id = ?' : '';
  const binds = sessionFilter > 0 ? [sessionFilter] : [];
  const [rows, count] = await Promise.all([
    env.DB.prepare(
      `SELECT u.id, u.file_name, u.file_type, u.file_size, u.total_pages, u.processing_status,
              u.extracted_count, u.matched_count, u.unmatched_count, u.duplicate_count, u.invalid_count,
              u.manual_review_count, u.uploaded_at, u.processed_at, u.error_message,
              u.exam_session_id, es.session_name, ad.name AS uploaded_by_name
         FROM file_uploads u
         JOIN exam_sessions es ON es.id = u.exam_session_id
         JOIN admins ad ON ad.id = u.uploaded_by
         ${where}
        ORDER BY u.uploaded_at DESC LIMIT ? OFFSET ?`
    )
      .bind(...binds, limit, offset)
      .all(),
    env.DB.prepare(`SELECT COUNT(*) AS total FROM file_uploads ${where}`).bind(...binds).first<{ total: number }>()
  ]);
  return json({ items: rows.results, total: count?.total || 0, limit, offset });
}

export async function handleUploadDetail({ request, env }: EnvContext, idText: string): Promise<Response> {
  await requireAdmin(env, request);
  const id = positiveId(idText);
  const upload = await env.DB.prepare(
    `SELECT u.*, es.session_name, es.academic_year, ad.name AS uploaded_by_name
       FROM file_uploads u JOIN exam_sessions es ON es.id = u.exam_session_id
       JOIN admins ad ON ad.id = u.uploaded_by WHERE u.id = ?`
  )
    .bind(id)
    .first<UploadRow>();
  if (!upload) notFound('Upload not found.');
  const summary = await env.DB.prepare(
    `SELECT validation_status, COUNT(*) AS count FROM import_records WHERE upload_id = ? GROUP BY validation_status`
  )
    .bind(id)
    .all();
  return json({ upload, summary: summary.results });
}

export async function handleImportPreview({ request, env, url }: EnvContext, idText: string): Promise<Response> {
  await requireAdmin(env, request);
  const id = positiveId(idText);
  const limit = Math.min(Math.max(Number(url.searchParams.get('limit') || 50), 1), 200);
  const offset = Math.max(Number(url.searchParams.get('offset') || 0), 0);
  const status = url.searchParams.get('status');
  const where = status ? 'AND validation_status = ?' : '';
  const binds = status ? [id, status, limit, offset] : [id, limit, offset];
  const rows = await env.DB.prepare(
    `SELECT id, record_type, page_number, source_line, extracted_data_json, corrected_data_json,
            validation_status, validation_errors, matched_student_id, matched_subject_id, reviewed_at
       FROM import_records WHERE upload_id = ? ${where}
      ORDER BY id ASC LIMIT ? OFFSET ?`
  )
    .bind(...binds)
    .all();
  return json({ items: rows.results, limit, offset });
}

export async function handleImportCorrection(ctx: EnvContext, idText: string): Promise<Response> {
  const { request, env } = ctx;
  const session = await requireAdmin(env, request);
  if (!canManageData(session.admin.role)) throw new ApiError(403, 'FORBIDDEN', 'Viewers cannot correct records.');
  const id = positiveId(idText);
  const body = await readJson<{ corrected_data?: Record<string, unknown>; validation_status?: string }>(request);
  if (!body.corrected_data || typeof body.corrected_data !== 'object') badRequest('corrected_data is required.');
  const allowedStatuses = ['pending', 'valid', 'invalid', 'duplicate', 'unmatched', 'approved', 'rejected'];
  const status = body.validation_status || 'valid';
  if (!allowedStatuses.includes(status)) badRequest('Invalid validation status.');
  const result = await env.DB.prepare(
    `UPDATE import_records
        SET corrected_data_json = ?, validation_status = ?, validation_errors = NULL, reviewed_by = ?, reviewed_at = ?
      WHERE id = ?`
  )
    .bind(JSON.stringify(body.corrected_data), status, session.admin.id, new Date().toISOString(), id)
    .run();
  if (result.meta.changes === 0) notFound('Import record not found.');
  await audit(env, session, 'correct_import', 'import_record', id, { status }, request);
  return json({ status: 'ok' });
}

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;
const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;
const EXAM_SESSIONS = new Set(['FORENOON', 'AFTERNOON', 'EVENING', 'MORNING', 'OTHER']);

function requiredPositiveInt(value: unknown, label: string): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) badRequest(`${label} is missing or invalid.`);
  return id;
}

function requiredText(value: unknown, label: string, maxLength: number): string {
  if (typeof value !== 'string' || !value.trim()) badRequest(`${label} is required.`);
  return value.trim().slice(0, maxLength);
}

function optionalText(value: unknown, label: string, maxLength: number): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') badRequest(`${label} is invalid.`);
  return value.trim().slice(0, maxLength) || null;
}

function requiredIsoDate(value: unknown): string {
  if (typeof value !== 'string' || !ISO_DATE.test(value)) badRequest('Exam date must use YYYY-MM-DD.');
  const parsed = new Date(`${value}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value) badRequest('Exam date is invalid.');
  return value;
}

function requiredTime(value: unknown, label: string): string {
  if (typeof value !== 'string' || !HHMM.test(value)) badRequest(`${label} must use HH:MM (24-hour).`);
  return value;
}

function parseCorrectedData(raw: string): Record<string, unknown> {
  let parsed: unknown;
  try {
    parsed = JSON.parse(raw);
  } catch {
    badRequest('An approved record contains invalid corrected data.');
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    badRequest('An approved record contains invalid corrected data.');
  }
  return parsed as Record<string, unknown>;
}

export async function handleImportApproval(ctx: EnvContext, idText: string): Promise<Response> {
  const { request, env } = ctx;
  const session = await requireAdmin(env, request);
  if (!canManageData(session.admin.role)) throw new ApiError(403, 'FORBIDDEN', 'Viewers cannot approve records.');
  const id = positiveId(idText);
  const upload = await env.DB.prepare('SELECT id, file_type, processing_status, exam_session_id FROM file_uploads WHERE id = ?')
    .bind(id)
    .first<UploadRow>();
  if (!upload) notFound('Upload not found.');
  if (upload.processing_status === 'approved') throw new ApiError(409, 'ALREADY_APPROVED', 'This upload has already been approved.');

  const records = await env.DB.prepare(
    `SELECT id, record_type, corrected_data_json, validation_status, matched_student_id, matched_subject_id
       FROM import_records WHERE upload_id = ? AND validation_status = 'approved'`
  )
    .bind(id)
    .all<{
      id: number;
      record_type: string;
      corrected_data_json: string;
      validation_status: string;
      matched_student_id: number | null;
      matched_subject_id: number | null;
    }>();
  if (!records.results.length) {
    throw new ApiError(422, 'NO_APPROVED_RECORDS', 'Approve at least one reviewed record before applying this upload.');
  }

  const [subjects, students] = await Promise.all([
    env.DB.prepare('SELECT id, course_id, semester_id FROM subjects WHERE is_active = 1')
      .all<{ id: number; course_id: number; semester_id: number }>(),
    env.DB.prepare('SELECT id FROM students WHERE is_active = 1').all<{ id: number }>()
  ]);
  const activeStudentIds = new Set(students.results.map((row) => row.id));

  const statements: D1PreparedStatement[] = [];
  for (const record of records.results) {
    const data = parseCorrectedData(record.corrected_data_json);
    const examSessionId = requiredPositiveInt(data.exam_session_id, 'Exam session');
    if (examSessionId !== upload.exam_session_id) {
      badRequest('An approved record does not belong to this upload session.');
    }

    if (record.record_type === 'timetable') {
      const courseId = requiredPositiveInt(data.course_id, 'Course');
      const semesterId = requiredPositiveInt(data.semester_id, 'Semester');
      const subjectId = requiredPositiveInt(data.subject_id, 'Subject');
      const subject = subjects.results.find(
        (row) => row.id === subjectId && row.course_id === courseId && row.semester_id === semesterId
      );
      if (!subject) badRequest('An approved timetable record references an unknown active subject mapping.');
      const examDate = requiredIsoDate(data.exam_date);
      const startTime = requiredTime(data.start_time, 'Start time');
      const endTime = requiredTime(data.end_time, 'End time');
      const examSession = String(data.exam_session ?? '').toUpperCase();
      if (!EXAM_SESSIONS.has(examSession)) badRequest('Exam session must be FORENOON, AFTERNOON, EVENING, MORNING or OTHER.');

      statements.push(
        env.DB.prepare(
          `INSERT INTO exam_timetables
             (exam_session_id, course_id, semester_id, subject_id, exam_date, exam_day, start_time, end_time, exam_session, publication_status, source_upload_id)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'unpublished', ?)
           ON CONFLICT(exam_session_id, course_id, semester_id, subject_id)
           DO UPDATE SET exam_date = excluded.exam_date, exam_day = excluded.exam_day,
                         start_time = excluded.start_time, end_time = excluded.end_time,
                         exam_session = excluded.exam_session, publication_status = 'unpublished',
                         source_upload_id = excluded.source_upload_id, updated_at = ?`
        )
          .bind(
            examSessionId,
            courseId,
            semesterId,
            subjectId,
            examDate,
            optionalText(data.exam_day, 'Exam day', 20),
            startTime,
            endTime,
            examSession,
            id,
            new Date().toISOString()
          )
      );
    } else {
      const studentId = requiredPositiveInt(data.student_id, 'Student');
      if (!activeStudentIds.has(studentId)) badRequest('An approved seating record references an unknown active student.');
      const blockName = requiredText(data.block_name, 'Block name', 80);
      const floorNumber = requiredText(data.floor_number, 'Floor number', 20);
      const roomNumber = requiredText(data.room_number, 'Room number', 40);

      statements.push(
        env.DB.prepare(
          `INSERT INTO seating_arrangements
             (exam_session_id, student_id, block_name, floor_number, room_number, publication_status, source_upload_id)
           VALUES (?, ?, ?, ?, ?, 'unpublished', ?)
           ON CONFLICT(exam_session_id, student_id)
           DO UPDATE SET block_name = excluded.block_name, floor_number = excluded.floor_number,
                         room_number = excluded.room_number, publication_status = 'unpublished',
                         source_upload_id = excluded.source_upload_id, updated_at = ?`
        )
          .bind(examSessionId, studentId, blockName, floorNumber, roomNumber, id, new Date().toISOString())
      );
    }
  }
  await env.DB.batch(statements);
  await env.DB.prepare("UPDATE file_uploads SET processing_status = 'approved' WHERE id = ?").bind(id).run();
  await audit(env, session, 'approve_import', 'file_upload', id, { records: records.results.length }, request);
  return json({ status: 'ok', applied: records.results.length, publicationStatus: 'unpublished' });
}
