import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { FileText, Upload } from 'lucide-react';
import { apiFetch, apiUpload, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { ListResponse } from '../lib/types';
import { Notice } from '../components/Notice';
import { PageHeading } from './DashboardPage';

interface UploadRow {
  id: number;
  file_name: string;
  file_type: string;
  file_size: number;
  total_pages: number | null;
  processing_status: string;
  extracted_count: number;
  matched_count: number;
  unmatched_count: number;
  duplicate_count: number;
  invalid_count: number;
  manual_review_count: number;
  uploaded_at: string;
  uploaded_by_name: string;
  session_name: string;
  error_message: string | null;
}

interface UploadPanelProps {
  type: 'timetable' | 'seating';
  sessions: Array<{ id: number; label: string }>;
  onUploaded: (message: string) => void;
}

export function UploadsPage({ onOpenReview }: { onOpenReview: (uploadId: number) => void }) {
  const [sessions, setSessions] = useState<Array<{ id: number; label: string }>>([]);
  const [uploads, setUploads] = useState<UploadRow[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [sessionResult, uploadResult] = await Promise.all([
        apiFetch<ListResponse<Record<string, unknown>>>('/api/admin/resources/sessions?limit=200'),
        apiFetch<ListResponse<UploadRow>>('/api/admin/uploads?limit=50')
      ]);
      setSessions(
        sessionResult.items.map((row) => ({
          id: Number(row.id),
          label: `${String(row.session_name)} · ${String(row.academic_year)}`
        }))
      );
      setUploads(uploadResult.items);
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const handleUploaded = async (message: string) => {
    setNotice(null);
    setError(null);
    await load();
    setNotice(message);
  };

  return (
    <div>
      <PageHeading title="Combined PDF uploads" description="Upload one combined timetable PDF and one combined seating PDF for each examination session. PDFs are extracted immediately and are never stored." />

      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      {notice && <div className="mt-6"><Notice tone="success">{notice}</Notice></div>}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <UploadPanel type="timetable" sessions={sessions} onUploaded={handleUploaded} />
        <UploadPanel type="seating" sessions={sessions} onUploaded={handleUploaded} />
      </div>

      <h2 className="mt-12 font-display text-xl text-green">Upload history</h2>
      <div className="mt-4 overflow-x-auto border border-line bg-white">
        {uploads.length ? (
          <table className="w-full min-w-[900px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-paperDeep/60 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                <th className="px-3 py-2.5 font-medium">File</th>
                <th className="px-3 py-2.5 font-medium">Session</th>
                <th className="px-3 py-2.5 font-medium">Status</th>
                <th className="px-3 py-2.5 font-medium">Pages</th>
                <th className="px-3 py-2.5 font-medium">Matched</th>
                <th className="px-3 py-2.5 font-medium">Flagged</th>
                <th className="px-3 py-2.5 font-medium">Uploaded</th>
                <th className="px-3 py-2.5 text-right font-medium">Actions</th>
              </tr>
            </thead>
            <tbody>
              {uploads.map((upload) => (
                <tr key={upload.id} className="border-b border-line/70 last:border-0">
                  <td className="max-w-[240px] px-3 py-2.5">
                    <div className="flex items-center gap-2">
                      <FileText size={14} className="shrink-0 text-muted" aria-hidden="true" />
                      <span className="truncate text-ink" title={upload.file_name}>{upload.file_name}</span>
                    </div>
                    <div className="mt-0.5 font-mono text-[10px] uppercase text-muted">{upload.file_type}</div>
                  </td>
                  <td className="px-3 py-2.5 text-xs text-muted">{upload.session_name}</td>
                  <td className="px-3 py-2.5 text-xs text-green">{upload.processing_status.replace('_', ' ')}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{upload.total_pages ?? '—'}</td>
                  <td className="px-3 py-2.5 font-mono text-xs">{upload.matched_count}</td>
                  <td className="px-3 py-2.5 font-mono text-xs text-accent">
                    {upload.unmatched_count + upload.duplicate_count + upload.invalid_count}
                  </td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-xs text-muted">{formatDateTime(upload.uploaded_at)}</td>
                  <td className="whitespace-nowrap px-3 py-2.5 text-right">
                    <button type="button" className="btn-quiet" onClick={() => onOpenReview(upload.id)}>Review</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-4 py-10 text-center text-sm text-muted">No uploads yet. Use the forms above to upload a combined PDF.</p>
        )}
      </div>
      {error && <p className="mt-4 text-xs text-muted">If extraction reports a scanned PDF, configure OCR_ENDPOINT and OCR_API_KEY as documented in the setup guide. Re-upload the PDF after configuring OCR.</p>}
    </div>
  );
}

function UploadPanel({ type, sessions, onUploaded }: UploadPanelProps) {
  const [sessionId, setSessionId] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!sessionId && sessions.length) setSessionId(String(sessions[0].id));
  }, [sessions, sessionId]);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    if (!file || !sessionId) return;
    setLoading(true);
    setError(null);
    try {
      const formData = new FormData();
      formData.append('file', file);
      formData.append('file_type', type);
      formData.append('exam_session_id', sessionId);
      const result = await apiUpload<{ message: string; extracted: number }>('/api/admin/uploads', formData);
      setFile(null);
      onUploaded(`${result.message} (${result.extracted} records extracted)`);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <form onSubmit={submit} className="border border-line bg-white p-5 sm:p-6">
      <div className="flex items-center gap-3">
        <Upload size={18} className="text-green" aria-hidden="true" />
        <h3 className="font-display text-lg text-green">{type === 'timetable' ? 'Timetable PDF' : 'Seating arrangement PDF'}</h3>
      </div>
      <p className="mt-2 text-xs leading-relaxed text-muted">
        {type === 'timetable'
          ? 'One PDF containing timetable rows for multiple courses and semesters.'
          : 'One PDF containing registration numbers and their block, floor and room.'}
      </p>
      {error && <div className="mt-4"><Notice tone="error">{error}</Notice></div>}
      <label className="mt-5 block">
        <span className="label-caps">Examination session</span>
        <select className="field-plain mt-2" value={sessionId} onChange={(event) => setSessionId(event.target.value)} required>
          <option value="">Select a session</option>
          {sessions.map((session) => (
            <option key={session.id} value={session.id}>{session.label}</option>
          ))}
        </select>
      </label>
      <label className="mt-5 block">
        <span className="label-caps">PDF file</span>
        <input
          type="file"
          accept="application/pdf,.pdf"
          className="mt-2 block w-full text-xs text-muted file:mr-3 file:border file:border-line file:bg-paper file:px-3 file:py-2 file:text-xs file:text-ink"
          onChange={(event) => setFile(event.target.files?.[0] || null)}
          required
        />
      </label>
      <button type="submit" className="btn-primary mt-5 w-full" disabled={loading || !file || !sessionId}>
        {loading ? 'Uploading…' : `Upload ${type} PDF`}
      </button>
    </form>
  );
}
