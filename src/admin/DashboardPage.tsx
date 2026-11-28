import { useEffect, useState, type ReactNode } from 'react';
import { ArrowUpRight, Clock3 } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import { Notice } from '../components/Notice';

interface DashboardData {
  stats: Record<string, number>;
  recentUploads: Array<Record<string, unknown>>;
  recentActivity: Array<Record<string, unknown>>;
  latestPublication: Record<string, unknown> | null;
}

export function DashboardPage({ onNavigate }: { onNavigate: (path: string) => void }) {
  const [data, setData] = useState<DashboardData | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    apiFetch<DashboardData>('/api/admin/dashboard')
      .then(setData)
      .catch((caught) => setError(errorMessage(caught)));
  }, []);

  if (error) return <Notice tone="error">{error}</Notice>;
  if (!data) return <p className="text-sm text-muted">Loading dashboard…</p>;

  const stats = [
    ['Students', data.stats.students || 0],
    ['Courses', data.stats.courses || 0],
    ['Semesters', data.stats.semesters || 0],
    ['Subjects', data.stats.subjects || 0],
    ['Exam sessions', data.stats.exam_sessions || 0],
    ['Timetable records', data.stats.timetable_records || 0],
    ['Published records', (data.stats.published_timetables || 0) + (data.stats.published_seating || 0)],
    ['Awaiting publication', (data.stats.unpublished_timetables || 0) + (data.stats.unpublished_seating || 0)]
  ] as const;

  return (
    <div>
      <PageHeading title="Overview" description="Live counts from the examination database and the latest activity." />

      <div className="mt-8 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4">
        {stats.map(([label, value]) => (
          <div key={label} className="bg-white px-4 py-5">
            <div className="label-caps">{label}</div>
            <div className="mt-2 font-display text-2xl text-green">{value}</div>
          </div>
        ))}
      </div>

      <div className="mt-8 grid gap-8 lg:grid-cols-2">
        <section>
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-xl text-green">Recent uploads</h2>
            <button type="button" className="btn-quiet" onClick={() => onNavigate('uploads')}>
              All uploads <ArrowUpRight size={13} aria-hidden="true" />
            </button>
          </div>
          <div className="mt-4 border border-line bg-white">
            {data.recentUploads.length ? (
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="border-b border-line bg-paperDeep/60 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                    <th className="px-3 py-2.5 font-medium">File</th>
                    <th className="px-3 py-2.5 font-medium">Type</th>
                    <th className="px-3 py-2.5 font-medium">Status</th>
                    <th className="px-3 py-2.5 font-medium">Records</th>
                  </tr>
                </thead>
                <tbody>
                  {data.recentUploads.map((upload) => (
                    <tr key={String(upload.id)} className="border-b border-line/70 last:border-0">
                      <td className="max-w-[220px] truncate px-3 py-2.5 text-ink" title={String(upload.file_name)}>{String(upload.file_name)}</td>
                      <td className="px-3 py-2.5 text-xs text-muted">{String(upload.file_type)}</td>
                      <td className="px-3 py-2.5 text-xs text-green">{String(upload.processing_status).replace('_', ' ')}</td>
                      <td className="px-3 py-2.5 font-mono text-xs text-ink">{String(upload.extracted_count)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : (
              <p className="px-4 py-8 text-sm text-muted">No PDFs have been uploaded yet.</p>
            )}
          </div>
        </section>

        <section>
          <h2 className="font-display text-xl text-green">Administrative activity</h2>
          <div className="mt-4 divide-y divide-line border border-line bg-white">
            {data.recentActivity.length ? (
              data.recentActivity.map((activity) => (
                <div key={String(activity.id)} className="flex items-start justify-between gap-4 px-4 py-3">
                  <div>
                    <div className="text-sm text-ink">{String(activity.action).replace('_', ' ')} · {String(activity.entity_type)}</div>
                    <div className="mt-0.5 text-xs text-muted">{String(activity.admin_name || 'System')}</div>
                  </div>
                  <div className="shrink-0 font-mono text-[10px] text-muted">{formatDateTime(String(activity.created_at))}</div>
                </div>
              ))
            ) : (
              <p className="px-4 py-8 text-sm text-muted">No activity recorded yet.</p>
            )}
          </div>
          {data.latestPublication && (
            <div className="mt-4 flex items-center gap-3 border-l-2 border-green bg-white px-4 py-3 text-sm text-muted">
              <Clock3 size={15} className="shrink-0 text-green" aria-hidden="true" />
              Latest publication: <span className="text-ink">{String(data.latestPublication.session_name)}</span>
              <span className="font-mono text-xs">v{String(data.latestPublication.version_number)}</span>
            </div>
          )}
        </section>
      </div>
    </div>
  );
}

export function PageHeading({ title, description, action }: { title: string; description: string; action?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-4 border-b border-line pb-6">
      <div>
        <p className="label-caps">Exam Cell</p>
        <h1 className="mt-2 font-display text-3xl text-green sm:text-4xl">{title}</h1>
        <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted">{description}</p>
      </div>
      {action}
    </div>
  );
}
