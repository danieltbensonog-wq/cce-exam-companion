export interface ExamRow {
  id: number;
  subject_code: string;
  subject_name: string;
  exam_date: string;
  exam_day: string | null;
  start_time: string;
  end_time: string;
  exam_session: string;
}

export interface SeatingInfo {
  block: string;
  floor: string;
  room: string;
  updatedAt: string;
}

export interface StudentLookupResponse {
  student: {
    registrationNumber: string;
    name: string | null;
    course: string;
    courseCode: string;
    semesterNumber: number;
    semester: string;
    academicYear: string;
  };
  exams: ExamRow[];
  seating: SeatingInfo | null;
  publication: {
    id: number;
    version: number;
    publishedAt: string | null;
    sessionName: string;
    examType: string;
    academicYear: string;
  };
  retrievedAt: string;
}

export interface PublicationStatusResponse {
  publication: {
    id: number;
    version: number;
    publishedAt: string | null;
    sessionName: string;
    academicYear: string;
  } | null;
}

export interface AdminUser {
  id: number;
  name: string;
  email: string;
  role: 'SUPER_ADMIN' | 'EXAM_ADMIN' | 'VIEWER';
}

export interface LoginResponse {
  status: 'ok' | 'mfa_required';
  admin?: AdminUser;
  challenge?: string;
  csrfToken?: string;
}

export interface ListResponse<T> {
  items: T[];
  total: number;
  limit: number;
  offset: number;
}
