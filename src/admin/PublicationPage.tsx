import { useCallback, useEffect, useState } from 'react';
import { Rocket, RotateCcw } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { ListResponse } from '../lib/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Notice } from '../components/Notice';
import { PageHeading } from './DashboardPage';

interface Version {
  id: number;
  session_name: string;
  academic_year: string;
  version_number: number;
  publication_status: string;
  published_at: string | null;
  published_by_name: string | null;
}

interface SessionRow {
  id: number;
  session_name: string;
  academic_year: string;
  status: string;
  publication_version: number;
}

export function PublicationPage({ canManage = true }: { canManage?: boolean }) {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [versions, setVersions] = useState<Version[]>([]);
  const [selected, setSelected] = useState('');
  const [counts, setCounts] = useState({ timetables: 0, seatings: 0, publishedTimetables: 0, publishedSeatings: 0 });
  const [action, setAction] = useState<'publish' | 'unpublish' | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessionResult, versionResult] = await Promise.all([
        apiFetch<ListResponse<SessionRow>>('/api/admin/resources/sessions?limit=200'),
        apiFetch<{ versions: Version[] }>('/api/admin/publication/status')
      ]);
      setSessions(sessionResult.items);
      setVersions(versionResult.versions);
      if (!selected && sessionResult.items.length) setSelected(String(sessionResult.items[0].id));
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [selected]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    if (!selected) return;
    void (async () => {
      try {
        const [timetables, seatings] = await Promise.all([
          apiFetch<ListResponse<Record<string, unknown>>>(`/api/admin/resources/timetables?exam_session_id=${selected}&limit=200`),
          apiFetch<ListResponse<Record<string, unknown>>>(`/api/admin/resources/seatings?exam_session_id=${selected}&limit=200`)
        ]);
        setCounts({
          timetables: timetables.items.filter((row) => row.publication_status === 'unpublished').length,
          seatings: seatings.items.filter((row) => row.publication_status === 'unpublished').length,
          publishedTimetables: timetables.items.filter((row) => row.publication_status === 'published').length,
          publishedSeatings: seatings.items.filter((row) => row.publication_status === 'published').length
        });
      } catch (caught) {
        setError(errorMessage(caught));
      }
    })();
  }, [selected]);

  const runAction = async () => {
    if (!action || !selected) return;
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      const result = await apiFetch<{ version: number; records?: number }>(`/api/admin/publication/${action}`, {
        method: 'POST',
        body: { exam_session_id: Number(selected) }
      });
      setNotice(`${action === 'publish' ? 'Published' : 'Unpublished'} successfully. Publication version ${result.version}.`);
      setAction(null);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
      setAction(null);
    } finally {
      setBusy(false);
    }
  };

  const current = sessions.find((session) => String(session.id) === selected);

  return (
    <div>
      <PageHeading title="Publication" description="Explicitly publish approved records. Every change increments the session's publication version so student apps can refresh automatically." />

      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      {notice && <div className="mt-6"><Notice tone="success">{notice}</Notice></div>}

      <div className="mt-8 grid gap-8 lg:grid-cols-[minmax(0,0.9fr)_minmax(0,1.1fr)]">
        <section className="border border-line bg-white p-5 sm:p-6">
          <h2 className="font-display text-xl text-green">Publish a session</h2>
          <label className="mt-5 block">
            <span className="label-caps">Examination session</span>
            <select className="field-plain mt-2" value={selected} onChange={(event) => setSelected(event.target.value)}>
              <option value="">Select a session</option>
              {sessions.map((session) => (
                <option key={session.id} value={session.id}>
                  {session.session_name} · {session.academic_year}
                </option>
              ))}
            </select>
          </label>

          {current && (
            <div className="mt-6 divide-y divide-line border-y border-line text-sm">
              <div className="flex justify-between py-3"><span className="text-muted">Session status</span><span className="text-ink">{current.status}</span></div>
              <div className="flex justify-between py-3"><span className="text-muted">Current version</span><span className="font-mono text-ink">v{current.publication_version}</span></div>
              <div className="flex justify-between py-3"><span className="text-muted">Unpublished timetable rows</span><span className="font-mono text-ink">{counts.timetables}</span></div>
              <div className="flex justify-between py-3"><span className="text-muted">Unpublished seating rows</span><span className="font-mono text-ink">{counts.seatings}</span></div>
              <div className="flex justify-between py-3"><span className="text-muted">Already visible to students</span><span className="font-mono text-ink">{counts.publishedTimetables + counts.publishedSeatings}</span></div>
            </div>
          )}

          {canManage ? (
            <div className="mt-7 flex flex-wrap gap-3">
              <button type="button" className="btn-primary" disabled={!selected || busy} onClick={() => setAction('publish')}>
                <Rocket size={15} aria-hidden="true" /> Publish updates
              </button>
              <button type="button" className="btn-secondary" disabled={!selected || busy} onClick={() => setAction('unpublish')}>
                <RotateCcw size={14} aria-hidden="true" /> Unpublish
              </button>
            </div>
          ) : (
            <p className="mt-7 border border-line bg-paper px-4 py-3 text-xs text-muted">
              Read-only access: publication history is visible, but only Exam Cell editors can publish or unpublish.
            </p>
          )}
          <p className="mt-5 text-xs leading-relaxed text-muted">
            Students always fetch from D1 on open and refresh. No examination results are cached in the PWA.
          </p>
        </section>

        <section>
          <h2 className="font-display text-xl text-green">Publication history</h2>
          <div className="mt-4 divide-y divide-line border border-line bg-white">
            {versions.length ? (
              versions.map((version) => (
                <div key={version.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div>
                    <div className="text-sm text-ink">{version.session_name} · {version.academic_year}</div>
                    <div className="mt-0.5 text-xs text-muted">{version.published_by_name || 'System'}</div>
                  </div>
                  <div className="text-right">
                    <div className={`font-mono text-[10px] uppercase tracking-[0.12em] ${version.publication_status === 'published' ? 'text-green' : 'text-accent'}`}>
                      v{version.version_number} · {version.publication_status}
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] text-muted">{formatDateTime(version.published_at)}</div>
                  </div>
                </div>
              ))
            ) : (
              <p className="px-4 py-10 text-center text-sm text-muted">No publications recorded yet.</p>
            )}
          </div>
        </section>
      </div>

      <ConfirmDialog
        open={action !== null}
        title={action === 'publish' ? 'Publish examination information?' : 'Unpublish this session?'}
        description={
          action === 'publish'
            ? 'All approved unpublished timetable and seating records for this session will become visible to students immediately.'
            : 'Students will no longer receive timetable or seating information for this session until it is published again.'
        }
        confirmLabel={action === 'publish' ? 'Publish' : 'Unpublish'}
        destructive={action === 'unpublish'}
        onCancel={() => setAction(null)}
        onConfirm={() => void runAction()}
      />
    </div>
  );
}
