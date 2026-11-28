import { CalendarDays, Clock3, RefreshCw, Settings2, Trash2 } from 'lucide-react';
import { Brand } from '../components/Brand';
import { branding } from '../config/branding';
import { daysUntil, formatDate, formatDateTime, maskRegistrationNumber, relativeExamLabel } from '../lib/format';
import type { ExamRow, StudentLookupResponse } from '../lib/types';

interface DashboardProps {
  data: StudentLookupResponse;
  refreshing: boolean;
  onRefresh: () => void;
  onChange: () => void;
  onClear: () => void;
}

export function Dashboard({ data, refreshing, onRefresh, onChange, onClear }: DashboardProps) {
  const { student, exams, seating, publication, retrievedAt } = data;
  const upcoming = exams.find((exam) => (daysUntil(exam.exam_date) ?? -1) >= 0) || exams[0];

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white/70">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Brand compact />
          <div className="flex items-center gap-2">
            <button type="button" className="btn-secondary" onClick={onRefresh} disabled={refreshing}>
              <RefreshCw size={14} className={refreshing ? 'animate-spin' : ''} aria-hidden="true" />
              {refreshing ? 'Refreshing' : 'Refresh'}
            </button>
            <button type="button" className="btn-quiet" onClick={onChange}>
              <Settings2 size={14} aria-hidden="true" /> Change
            </button>
            <button type="button" className="btn-quiet" onClick={onClear}>
              <Trash2 size={14} aria-hidden="true" /> Clear
            </button>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-page px-5 py-8 sm:px-8 sm:py-10">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
          <div>
            <p className="label-caps">Examination information</p>
            <h1 className="mt-3 font-display text-3xl text-green sm:text-4xl">Welcome back.</h1>
            <p className="mt-2 text-sm text-muted">
              {student.course} · Semester {student.semesterNumber} ({student.semester}) · {student.academicYear}
            </p>
          </div>
          <div className="text-left sm:text-right">
            <div className="label-caps">Saved registration number</div>
            <div className="mt-1 font-mono text-sm tracking-wide text-ink">{maskRegistrationNumber(student.registrationNumber)}</div>
            {student.name && <div className="mt-1 text-xs text-muted">{student.name}</div>}
          </div>
        </div>

        {upcoming && <UpcomingExam exam={upcoming} />}

        <div className="mt-9 grid gap-8 lg:grid-cols-[minmax(0,1.35fr)_minmax(280px,0.65fr)]">
          <section aria-labelledby="timetable-heading">
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="timetable-heading" className="font-display text-2xl text-green">
                Examination timetable
              </h2>
              <span className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
                {publication.sessionName} · v{publication.version}
              </span>
            </div>
            {exams.length ? (
              <TimetableTable exams={exams} />
            ) : (
              <div className="mt-5 border border-line bg-white px-5 py-8 text-sm text-muted">
                No timetable has been published for your course and semester yet. Information will appear here after the
                Exam Cell publishes the new examination session.
              </div>
            )}
          </section>

          <section aria-labelledby="seating-heading">
            <h2 id="seating-heading" className="font-display text-2xl text-green">
              Seating arrangement
            </h2>
            <div className="mt-5">
              {seating ? (
                <div className="border border-green bg-green p-6 text-paper">
                  <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-paper/70">Your assigned place</p>
                  <div className="mt-5 grid grid-cols-3 gap-4">
                    <Value label="Block" value={seating.block} />
                    <Value label="Floor" value={seating.floor} />
                    <Value label="Room" value={seating.room} />
                  </div>
                  <p className="mt-6 border-t border-paper/25 pt-4 text-[11px] leading-relaxed text-paper/70">
                    Follow the block and room displayed at the examination hall on the day of the exam.
                  </p>
                </div>
              ) : (
                <div className="border border-line bg-white p-6 text-sm leading-relaxed text-muted">
                  Your seating arrangement has not been published yet.
                </div>
              )}
            </div>

            <div className="mt-6 border-t border-line pt-5 text-xs leading-relaxed text-muted">
              <div className="flex justify-between gap-3">
                <span>Last retrieved</span>
                <span className="text-right text-ink">{formatDateTime(retrievedAt)}</span>
              </div>
              <div className="mt-2 flex justify-between gap-3">
                <span>Published</span>
                <span className="text-right text-ink">{formatDateTime(publication.publishedAt)}</span>
              </div>
            </div>
          </section>
        </div>
      </main>

      <footer className="border-t border-line px-5 py-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        {branding.collegeName} · {branding.appName}
      </footer>
    </div>
  );
}

function Value({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <div className="font-mono text-[9px] uppercase tracking-[0.16em] text-paper/60">{label}</div>
      <div className="mt-1 break-words font-display text-xl text-paper">{value}</div>
    </div>
  );
}

function UpcomingExam({ exam }: { exam: ExamRow }) {
  const label = relativeExamLabel(exam.exam_date);
  return (
    <section className="mt-8 border-l-4 border-accent bg-white px-5 py-5 sm:px-6" aria-label="Next examination">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="label-caps text-accent">Next examination</p>
          <h2 className="mt-2 font-display text-2xl text-green">{exam.subject_name}</h2>
          <p className="mt-1 font-mono text-xs text-muted">{exam.subject_code}</p>
        </div>
        <div className="text-right">
          <div className="font-display text-2xl text-ink">{formatDate(exam.exam_date)}</div>
          {label && <div className="mt-1 font-mono text-[10px] uppercase tracking-[0.14em] text-accent">{label}</div>}
        </div>
      </div>
      <div className="mt-4 flex flex-wrap gap-x-8 gap-y-2 border-t border-line pt-4 text-sm text-muted">
        <span className="inline-flex items-center gap-2">
          <CalendarDays size={15} aria-hidden="true" /> {exam.exam_day || 'Day not published'}
        </span>
        <span className="inline-flex items-center gap-2">
          <Clock3 size={15} aria-hidden="true" /> {exam.start_time} – {exam.end_time}
        </span>
        <span>{exam.exam_session}</span>
      </div>
    </section>
  );
}

function TimetableTable({ exams }: { exams: ExamRow[] }) {
  return (
    <>
      <div className="mt-5 hidden overflow-hidden border border-line bg-white md:block">
        <table className="w-full border-collapse text-left text-sm">
          <thead>
            <tr className="border-b border-line bg-paperDeep/60 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
              <th className="px-4 py-3 font-medium">Date</th>
              <th className="px-4 py-3 font-medium">Subject</th>
              <th className="px-4 py-3 font-medium">Time</th>
              <th className="px-4 py-3 font-medium">Session</th>
            </tr>
          </thead>
          <tbody>
            {exams.map((exam) => (
              <tr key={exam.id} className="border-b border-line/70 last:border-0">
                <td className="whitespace-nowrap px-4 py-3 align-top">
                  <div className="text-ink">{formatDate(exam.exam_date)}</div>
                  <div className="mt-0.5 text-xs text-muted">{exam.exam_day || '—'}</div>
                </td>
                <td className="px-4 py-3 align-top">
                  <div className="font-medium text-ink">{exam.subject_name}</div>
                  <div className="mt-0.5 font-mono text-[11px] text-muted">{exam.subject_code}</div>
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top font-mono text-xs text-ink">
                  {exam.start_time} – {exam.end_time}
                </td>
                <td className="whitespace-nowrap px-4 py-3 align-top text-xs text-muted">{exam.exam_session}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      <div className="mt-5 divide-y divide-line border border-line bg-white md:hidden">
        {exams.map((exam) => (
          <div key={exam.id} className="px-4 py-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-medium text-ink">{exam.subject_name}</div>
                <div className="mt-0.5 font-mono text-[11px] text-muted">{exam.subject_code}</div>
              </div>
              <div className="shrink-0 text-right text-xs text-ink">
                <div>{formatDate(exam.exam_date)}</div>
                <div className="mt-0.5 text-muted">{exam.exam_day || '—'}</div>
              </div>
            </div>
            <div className="mt-3 flex gap-5 border-t border-line/70 pt-3 font-mono text-[11px] text-muted">
              <span>{exam.start_time} – {exam.end_time}</span>
              <span>{exam.exam_session}</span>
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
