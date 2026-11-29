import z from 'zod';
import { badRequest } from './errors';
import { formatKtuRegistrationValidation } from '../../shared/ktu';

// Zod's default export is the namespace object in both Workers and Vitest.

export const registrationNumberSchema = z
  .string()
  .trim()
  .transform((value) => value.toUpperCase())
  .refine((value) => formatKtuRegistrationValidation(value).startsWith('Valid'), (value) => ({
    message: formatKtuRegistrationValidation(value)
  }));

export const emailSchema = z.string().trim().toLowerCase().email('Enter a valid email address.');

export const passwordSchema = z.string().min(12, 'Password must be at least 12 characters.').max(128);

export const isoDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, 'Use YYYY-MM-DD.');

export const timeSchema = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'Use HH:MM (24-hour).');

export const courseSchema = z.object({
  course_name: z.string().trim().min(2).max(160),
  course_code: z.string().trim().min(2).max(24).regex(/^[A-Z0-9-]+$/i),
  description: z.string().trim().max(500).optional().nullable()
});

export const semesterSchema = z.object({
  course_id: z.number().int().positive(),
  semester_number: z.number().int().min(1).max(12),
  semester_name: z.string().trim().min(1).max(40),
  academic_year: z.string().trim().min(4).max(20),
  batch_code: z.string().trim().max(24).regex(/^[A-Z0-9-]*$/i).optional().default('')
});

export const studentSchema = z.object({
  registration_number: registrationNumberSchema,
  student_name: z.string().trim().max(160).optional().nullable(),
  name_public: z.boolean().optional(),
  course_id: z.number().int().positive(),
  semester_id: z.number().int().positive(),
  is_active: z.boolean().optional()
});

export const subjectSchema = z.object({
  subject_code: z.string().trim().min(2).max(24).regex(/^[A-Z0-9-]+$/i),
  subject_name: z.string().trim().min(2).max(200),
  course_id: z.number().int().positive(),
  semester_id: z.number().int().positive(),
  is_active: z.boolean().optional()
});

export const examSessionSchema = z.object({
  session_name: z.string().trim().min(2).max(120),
  academic_year: z.string().trim().min(4).max(20),
  exam_type: z.string().trim().min(2).max(60),
  start_date: isoDateSchema,
  end_date: isoDateSchema,
  status: z.enum(['draft', 'active', 'published', 'archived']).optional()
});

export const timetableSchema = z.object({
  exam_session_id: z.number().int().positive(),
  course_id: z.number().int().positive(),
  semester_id: z.number().int().positive(),
  subject_id: z.number().int().positive(),
  exam_date: isoDateSchema,
  exam_day: z.string().trim().max(20).optional().nullable(),
  start_time: timeSchema,
  end_time: timeSchema,
  exam_session: z.enum(['FORENOON', 'AFTERNOON', 'EVENING', 'MORNING', 'OTHER']),
  publication_status: z.enum(['unpublished', 'published', 'archived']).optional()
});

export const seatingSchema = z.object({
  exam_session_id: z.number().int().positive(),
  student_id: z.number().int().positive(),
  block_name: z.string().trim().min(1).max(80),
  floor_number: z.string().trim().min(1).max(20),
  room_number: z.string().trim().min(1).max(40),
  publication_status: z.enum(['unpublished', 'published', 'archived']).optional()
});

export const correctionSchema = z.object({
  corrected_data: z.record(z.unknown()),
  validation_status: z.enum(['pending', 'valid', 'invalid', 'duplicate', 'unmatched', 'approved', 'rejected']).optional()
});

export function parseOrThrow<T>(schema: z.ZodType<T>, data: unknown): T {
  const result = schema.safeParse(data);
  if (!result.success) {
    badRequest('Invalid input.', result.error.issues.map((issue) => ({ path: issue.path.join('.'), message: issue.message })));
  }
  return result.data;
}

export function positiveId(value: string | undefined): number {
  const id = Number(value);
  if (!Number.isSafeInteger(id) || id <= 0) badRequest('Invalid resource id.');
  return id;
}
