-- DEVELOPMENT ONLY. Contains fictional data. Never run in production.
-- Usage: npm run db:seed:local

PRAGMA foreign_keys = ON;

INSERT INTO courses (course_name, course_code, description) VALUES
  ('Computer Science and Engineering', 'CS', 'B.Tech programme'),
  ('Electronics and Communication Engineering', 'EC', 'B.Tech programme'),
  ('Electrical and Electronics Engineering', 'EE', 'B.Tech programme');

INSERT INTO semesters (course_id, semester_number, semester_name, academic_year, batch_code) VALUES
  (1, 1, 'S1', '2025-26', 'CSD'),
  (1, 2, 'S2', '2025-26', 'CSD'),
  (1, 3, 'S3', '2025-26', 'CSD'),
  (2, 1, 'S1', '2025-26', 'ECD'),
  (3, 1, 'S1', '2025-26', 'EED');

INSERT INTO students (registration_number, student_name, name_public, course_id, semester_id) VALUES
  ('DEMO-CSE-001', 'Demo Student One', 1, 1, 3),
  ('DEMO-CSE-002', 'Demo Student Two', 0, 1, 3),
  ('DEMO-ECE-001', 'Demo Student Three', 0, 2, 4),
  ('DEMO-EEE-001', 'Demo Student Four', 0, 3, 5);

INSERT INTO subjects (subject_code, subject_name, course_id, semester_id) VALUES
  ('CSE301', 'Data Structures and Algorithms', 1, 3),
  ('CSE302', 'Database Management Systems', 1, 3),
  ('CSE303', 'Operating Systems', 1, 3),
  ('ECE101', 'Circuit Theory', 2, 4);

INSERT INTO exam_sessions (session_name, academic_year, exam_type, start_date, end_date, status) VALUES
  ('Odd Semester Examination', '2025-26', 'END_SEM', '2026-01-05', '2026-01-20', 'published');

INSERT INTO exam_timetables
  (exam_session_id, course_id, semester_id, subject_id, exam_date, exam_day, start_time, end_time, exam_session, publication_status)
VALUES
  (1, 1, 3, 1, '2026-01-06', 'Tuesday', '09:30', '12:30', 'FORENOON', 'published'),
  (1, 1, 3, 2, '2026-01-09', 'Friday', '09:30', '12:30', 'FORENOON', 'published'),
  (1, 1, 3, 3, '2026-01-13', 'Tuesday', '14:00', '17:00', 'AFTERNOON', 'published'),
  (1, 2, 4, 4, '2026-01-07', 'Wednesday', '09:30', '12:30', 'FORENOON', 'unpublished');

INSERT INTO seating_arrangements (exam_session_id, student_id, block_name, floor_number, room_number, publication_status) VALUES
  (1, 1, 'Block A', '2', 'A-201', 'published'),
  (1, 2, 'Block A', '2', 'A-201', 'published'),
  (1, 3, 'Block B', '1', 'B-104', 'unpublished'),
  (1, 4, 'Block C', '3', 'C-302', 'published');

INSERT INTO publication_versions (exam_session_id, version_number, publication_status, published_at) VALUES
  (1, 1, 'published', '2025-12-20T06:00:00.000Z');
