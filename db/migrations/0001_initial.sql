-- College Exam Companion — initial schema
-- All timestamps are UTC ISO-8601 strings.

PRAGMA foreign_keys = ON;

CREATE TABLE admins (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  email TEXT NOT NULL COLLATE NOCASE UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL CHECK (role IN ('SUPER_ADMIN','EXAM_ADMIN','VIEWER')),
  mfa_enabled INTEGER NOT NULL DEFAULT 0,
  mfa_secret_encrypted TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  last_login_at TEXT
);

CREATE TABLE courses (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_name TEXT NOT NULL,
  course_code TEXT NOT NULL COLLATE NOCASE UNIQUE,
  description TEXT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE semesters (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  semester_number INTEGER NOT NULL CHECK (semester_number BETWEEN 1 AND 12),
  semester_name TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  batch_code TEXT NOT NULL DEFAULT '',
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (course_id, semester_number, academic_year, batch_code)
);
CREATE INDEX idx_semesters_course ON semesters(course_id, academic_year);

CREATE TABLE students (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  registration_number TEXT NOT NULL COLLATE NOCASE UNIQUE,
  student_name TEXT,
  name_public INTEGER NOT NULL DEFAULT 0,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  semester_id INTEGER NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_students_course_semester ON students(course_id, semester_id);
CREATE INDEX idx_students_active_reg ON students(is_active, registration_number);

CREATE TABLE subjects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_code TEXT NOT NULL COLLATE NOCASE,
  subject_name TEXT NOT NULL,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  semester_id INTEGER NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  is_active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (course_id, semester_id, subject_code)
);
CREATE INDEX idx_subjects_lookup ON subjects(course_id, semester_id, subject_code);

CREATE TABLE exam_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  session_name TEXT NOT NULL,
  academic_year TEXT NOT NULL,
  exam_type TEXT NOT NULL,
  start_date TEXT NOT NULL,
  end_date TEXT NOT NULL,
  status TEXT NOT NULL DEFAULT 'active' CHECK (status IN ('draft','active','published','archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (session_name, academic_year)
);
CREATE INDEX idx_sessions_status ON exam_sessions(status, start_date);

CREATE TABLE file_uploads (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  file_name TEXT NOT NULL,
  file_type TEXT NOT NULL CHECK (file_type IN ('timetable','seating')),
  sha256 TEXT NOT NULL,
  file_size INTEGER NOT NULL,
  mime_type TEXT NOT NULL,
  total_pages INTEGER,
  processing_status TEXT NOT NULL DEFAULT 'uploaded'
    CHECK (processing_status IN ('uploaded','processing','extracted','needs_review','failed','approved','rejected')),
  extracted_count INTEGER NOT NULL DEFAULT 0,
  matched_count INTEGER NOT NULL DEFAULT 0,
  unmatched_count INTEGER NOT NULL DEFAULT 0,
  duplicate_count INTEGER NOT NULL DEFAULT 0,
  invalid_count INTEGER NOT NULL DEFAULT 0,
  manual_review_count INTEGER NOT NULL DEFAULT 0,
  exam_session_id INTEGER NOT NULL REFERENCES exam_sessions(id) ON DELETE RESTRICT,
  uploaded_by INTEGER NOT NULL REFERENCES admins(id) ON DELETE RESTRICT,
  uploaded_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  processed_at TEXT,
  error_message TEXT
);
CREATE INDEX idx_uploads_session ON file_uploads(exam_session_id, uploaded_at DESC);

CREATE TABLE import_records (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  upload_id INTEGER NOT NULL REFERENCES file_uploads(id) ON DELETE CASCADE,
  record_type TEXT NOT NULL CHECK (record_type IN ('timetable','seating')),
  page_number INTEGER,
  source_line TEXT,
  extracted_data_json TEXT NOT NULL,
  corrected_data_json TEXT,
  validation_status TEXT NOT NULL DEFAULT 'pending'
    CHECK (validation_status IN ('pending','valid','invalid','duplicate','unmatched','approved','rejected')),
  validation_errors TEXT,
  matched_student_id INTEGER REFERENCES students(id) ON DELETE SET NULL,
  matched_subject_id INTEGER REFERENCES subjects(id) ON DELETE SET NULL,
  reviewed_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  reviewed_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_import_upload_status ON import_records(upload_id, validation_status);
CREATE INDEX idx_import_student ON import_records(matched_student_id);

CREATE TABLE exam_timetables (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
  course_id INTEGER NOT NULL REFERENCES courses(id) ON DELETE RESTRICT,
  semester_id INTEGER NOT NULL REFERENCES semesters(id) ON DELETE RESTRICT,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  exam_date TEXT NOT NULL,
  exam_day TEXT,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  exam_session TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'unpublished'
    CHECK (publication_status IN ('unpublished','published','archived')),
  source_upload_id INTEGER REFERENCES file_uploads(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (exam_session_id, course_id, semester_id, subject_id)
);
CREATE INDEX idx_timetables_publication ON exam_timetables(exam_session_id, course_id, semester_id, publication_status, exam_date);

CREATE TABLE exam_timetable_exceptions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE CASCADE,
  subject_id INTEGER NOT NULL REFERENCES subjects(id) ON DELETE RESTRICT,
  exam_date TEXT NOT NULL,
  exam_day TEXT,
  start_time TEXT NOT NULL,
  end_time TEXT NOT NULL,
  exam_session TEXT NOT NULL,
  publication_status TEXT NOT NULL DEFAULT 'unpublished'
    CHECK (publication_status IN ('unpublished','published','archived')),
  source_upload_id INTEGER REFERENCES file_uploads(id) ON DELETE SET NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (exam_session_id, student_id, subject_id)
);

CREATE TABLE seating_arrangements (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
  student_id INTEGER NOT NULL REFERENCES students(id) ON DELETE RESTRICT,
  block_name TEXT NOT NULL,
  floor_number TEXT NOT NULL,
  room_number TEXT NOT NULL,
  source_upload_id INTEGER REFERENCES file_uploads(id) ON DELETE SET NULL,
  publication_status TEXT NOT NULL DEFAULT 'unpublished'
    CHECK (publication_status IN ('unpublished','published','archived')),
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  updated_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (exam_session_id, student_id)
);
CREATE INDEX idx_seating_publication ON seating_arrangements(exam_session_id, student_id, publication_status);

CREATE TABLE publication_versions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  exam_session_id INTEGER NOT NULL REFERENCES exam_sessions(id) ON DELETE CASCADE,
  version_number INTEGER NOT NULL,
  publication_status TEXT NOT NULL CHECK (publication_status IN ('published','unpublished','archived')),
  published_by INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  published_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  UNIQUE (exam_session_id, version_number)
);
CREATE INDEX idx_publication_latest ON publication_versions(exam_session_id, publication_status, version_number DESC);

CREATE TABLE admin_sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  session_token_hash TEXT NOT NULL UNIQUE,
  csrf_token_hash TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now')),
  revoked_at TEXT
);
CREATE INDEX idx_sessions_admin ON admin_sessions(admin_id, expires_at);

CREATE TABLE admin_mfa_challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  challenge_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  failed_attempts INTEGER NOT NULL DEFAULT 0,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE admin_recovery_codes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  code_hash TEXT NOT NULL UNIQUE,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE password_reset_tokens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER NOT NULL REFERENCES admins(id) ON DELETE CASCADE,
  token_hash TEXT NOT NULL UNIQUE,
  expires_at TEXT NOT NULL,
  used_at TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);

CREATE TABLE rate_limits (
  key TEXT NOT NULL,
  window_start TEXT NOT NULL,
  count INTEGER NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);

CREATE TABLE admin_audit_logs (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  admin_id INTEGER REFERENCES admins(id) ON DELETE SET NULL,
  action TEXT NOT NULL,
  entity_type TEXT NOT NULL,
  entity_id TEXT,
  details_json TEXT,
  ip_address TEXT,
  created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
);
CREATE INDEX idx_audit_created ON admin_audit_logs(created_at DESC);
CREATE INDEX idx_audit_admin ON admin_audit_logs(admin_id, created_at DESC);
