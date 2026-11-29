PRAGMA foreign_keys = OFF;

DROP TABLE IF EXISTS semesters;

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

PRAGMA foreign_keys = ON;
