export type FieldType = 'text' | 'number' | 'date' | 'time' | 'textarea' | 'select' | 'checkbox';

export interface FieldConfig {
  name: string;
  label: string;
  type: FieldType;
  required?: boolean;
  optionsEndpoint?: string;
  optionLabel?: (row: Record<string, unknown>) => string;
  selectOptions?: Array<{ value: string; label: string }>;
}

export interface ColumnConfig {
  key: string;
  label: string;
  render?: (row: Record<string, unknown>) => string;
}

export interface ResourcePageConfig {
  path: string;
  title: string;
  description: string;
  endpoint: string;
  columns: ColumnConfig[];
  fields: FieldConfig[];
  searchPlaceholder: string;
  deletable?: boolean;
}

const sessionOptions: FieldConfig = {
  name: 'exam_session_id',
  label: 'Examination session',
  type: 'select',
  required: true,
  optionsEndpoint: '/api/admin/resources/sessions?limit=200',
  optionLabel: (row) => `${row.session_name} · ${row.academic_year}`
};

const courseOptions: FieldConfig = {
  name: 'course_id',
  label: 'Course',
  type: 'select',
  required: true,
  optionsEndpoint: '/api/admin/resources/courses?limit=200',
  optionLabel: (row) => `${row.course_code} — ${row.course_name}`
};

const semesterOptions: FieldConfig = {
  name: 'semester_id',
  label: 'Semester',
  type: 'select',
  required: true,
  optionsEndpoint: '/api/admin/resources/semesters?limit=200',
  optionLabel: (row) => `${row.course_code} · ${row.semester_name} · ${row.academic_year}`
};

const subjectOptions: FieldConfig = {
  name: 'subject_id',
  label: 'Subject',
  type: 'select',
  required: true,
  optionsEndpoint: '/api/admin/resources/subjects?limit=300',
  optionLabel: (row) => `${row.subject_code} — ${row.subject_name}`
};

const studentOptions: FieldConfig = {
  name: 'student_id',
  label: 'Student',
  type: 'select',
  required: true,
  optionsEndpoint: '/api/admin/resources/students?limit=300',
  optionLabel: (row) => `${row.registration_number}${row.student_name ? ` — ${row.student_name}` : ''}`
};

export const resourcePages: Record<string, ResourcePageConfig> = {
  courses: {
    path: 'courses',
    title: 'Courses',
    description: 'Academic programmes offered by the college. Codes are unique and used when matching PDF records.',
    endpoint: '/api/admin/resources/courses',
    searchPlaceholder: 'Search by name or code',
    columns: [
      { key: 'course_code', label: 'Code' },
      { key: 'course_name', label: 'Course' },
      { key: 'description', label: 'Description', render: (row) => String(row.description || '—') },
      { key: 'is_active', label: 'Status', render: (row) => (row.is_active ? 'Active' : 'Inactive') }
    ],
    fields: [
      { name: 'course_name', label: 'Course name', type: 'text', required: true },
      { name: 'course_code', label: 'Course code', type: 'text', required: true },
      { name: 'description', label: 'Description', type: 'textarea' }
    ],
    deletable: true
  },
  semesters: {
    path: 'semesters',
    title: 'Semesters',
    description: 'Semester and academic-year combinations linked to each course.',
    endpoint: '/api/admin/resources/semesters',
    searchPlaceholder: 'Search semester, year or course',
    columns: [
      { key: 'course_code', label: 'Course' },
      { key: 'batch_code', label: 'Batch' },
      { key: 'semester_name', label: 'Semester' },
      { key: 'academic_year', label: 'Year' },
      { key: 'is_active', label: 'Status', render: (row) => (row.is_active ? 'Active' : 'Inactive') }
    ],
    fields: [
      courseOptions,
      { name: 'batch_code', label: 'Batch / specialization code', type: 'text' },
      { name: 'semester_number', label: 'Semester number', type: 'number', required: true },
      { name: 'semester_name', label: 'Semester name', type: 'text', required: true },
      { name: 'academic_year', label: 'Academic year', type: 'text', required: true }
    ],
    deletable: true
  },
  students: {
    path: 'students',
    title: 'Students',
    description: 'Student records used to match registration numbers from the seating PDF.',
    endpoint: '/api/admin/resources/students',
    searchPlaceholder: 'Search registration number or name',
    columns: [
      { key: 'registration_number', label: 'Registration no.' },
      { key: 'student_name', label: 'Name', render: (row) => String(row.student_name || '—') },
      { key: 'course_code', label: 'Course' },
      { key: 'semester_name', label: 'Semester' },
      { key: 'is_active', label: 'Status', render: (row) => (row.is_active ? 'Active' : 'Inactive') }
    ],
    fields: [
      { name: 'registration_number', label: 'Registration number', type: 'text', required: true },
      { name: 'student_name', label: 'Student name', type: 'text' },
      { name: 'name_public', label: 'Show name to students', type: 'checkbox' },
      courseOptions,
      semesterOptions,
      { name: 'is_active', label: 'Active', type: 'checkbox' }
    ],
    deletable: true
  },
  subjects: {
    path: 'subjects',
    title: 'Subjects',
    description: 'Subjects mapped to courses and semesters for timetable matching.',
    endpoint: '/api/admin/resources/subjects',
    searchPlaceholder: 'Search subject code or name',
    columns: [
      { key: 'subject_code', label: 'Code' },
      { key: 'subject_name', label: 'Subject' },
      { key: 'course_code', label: 'Course' },
      { key: 'semester_name', label: 'Semester' },
      { key: 'is_active', label: 'Status', render: (row) => (row.is_active ? 'Active' : 'Inactive') }
    ],
    fields: [
      { name: 'subject_code', label: 'Subject code', type: 'text', required: true },
      { name: 'subject_name', label: 'Subject name', type: 'text', required: true },
      courseOptions,
      semesterOptions,
      { name: 'is_active', label: 'Active', type: 'checkbox' }
    ],
    deletable: true
  },
  sessions: {
    path: 'sessions',
    title: 'Examination sessions',
    description: 'Create a session for each examination period before uploading PDFs.',
    endpoint: '/api/admin/resources/sessions',
    searchPlaceholder: 'Search session or academic year',
    columns: [
      { key: 'session_name', label: 'Session' },
      { key: 'academic_year', label: 'Year' },
      { key: 'exam_type', label: 'Type' },
      { key: 'status', label: 'Status' },
      { key: 'publication_version', label: 'Version', render: (row) => String(row.publication_version || 0) }
    ],
    fields: [
      { name: 'session_name', label: 'Session name', type: 'text', required: true },
      { name: 'academic_year', label: 'Academic year', type: 'text', required: true },
      { name: 'exam_type', label: 'Examination type', type: 'text', required: true },
      { name: 'start_date', label: 'Start date', type: 'date', required: true },
      { name: 'end_date', label: 'End date', type: 'date', required: true },
      {
        name: 'status',
        label: 'Status',
        type: 'select',
        selectOptions: ['draft', 'active', 'published', 'archived'].map((value) => ({ value, label: value }))
      }
    ],
    deletable: true
  },
  timetables: {
    path: 'timetables',
    title: 'Timetable records',
    description: 'Approved examination records. Publishing makes them visible to students.',
    endpoint: '/api/admin/resources/timetables',
    searchPlaceholder: 'Search subject, course or batch',
    columns: [
      { key: 'exam_date', label: 'Date' },
      { key: 'subject_code', label: 'Code' },
      { key: 'subject_name', label: 'Subject' },
      { key: 'course_code', label: 'Course' },
      { key: 'batch_code', label: 'Batch' },
      { key: 'semester_name', label: 'Semester' },
      { key: 'start_time', label: 'Time', render: (row) => `${row.start_time} – ${row.end_time}` },
      { key: 'publication_status', label: 'Status' }
    ],
    fields: [
      sessionOptions,
      courseOptions,
      semesterOptions,
      subjectOptions,
      { name: 'exam_date', label: 'Examination date', type: 'date', required: true },
      { name: 'exam_day', label: 'Day' , type: 'text' },
      { name: 'start_time', label: 'Start time', type: 'time', required: true },
      { name: 'end_time', label: 'End time', type: 'time', required: true },
      {
        name: 'exam_session',
        label: 'Session',
        type: 'select',
        required: true,
        selectOptions: ['FORENOON', 'AFTERNOON', 'EVENING', 'OTHER'].map((value) => ({ value, label: value }))
      },
      {
        name: 'publication_status',
        label: 'Publication',
        type: 'select',
        selectOptions: ['unpublished', 'published', 'archived'].map((value) => ({ value, label: value }))
      }
    ],
    deletable: true
  },
  seatings: {
    path: 'seatings',
    title: 'Seating records',
    description: 'Approved room assignments. Publishing makes them visible to the matching student.',
    endpoint: '/api/admin/resources/seatings',
    searchPlaceholder: 'Search registration number, batch, block or room',
    columns: [
      { key: 'registration_number', label: 'Registration no.' },
      { key: 'course_code', label: 'Course' },
      { key: 'batch_code', label: 'Batch' },
      { key: 'block_name', label: 'Block' },
      { key: 'floor_number', label: 'Floor' },
      { key: 'room_number', label: 'Room' },
      { key: 'publication_status', label: 'Status' }
    ],
    fields: [
      sessionOptions,
      studentOptions,
      { name: 'block_name', label: 'Block name', type: 'text', required: true },
      { name: 'floor_number', label: 'Floor number', type: 'text', required: true },
      { name: 'room_number', label: 'Room number', type: 'text', required: true },
      {
        name: 'publication_status',
        label: 'Publication',
        type: 'select',
        selectOptions: ['unpublished', 'published', 'archived'].map((value) => ({ value, label: value }))
      }
    ],
    deletable: true
  }
};

export const resourceConfigs = resourcePages;
