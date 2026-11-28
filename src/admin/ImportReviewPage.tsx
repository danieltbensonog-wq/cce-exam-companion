import { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, CheckCheck, CheckCircle2 } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { Notice } from '../components/Notice';
import { PageHeading } from './DashboardPage';
import { ConfirmDialog } from '../components/ConfirmDialog';

interface ImportRecord {
  id: number;
  record_type: string;
  source_line: string;
  extracted_data_json: string;
  corrected_data_json: string;
  validation_status: string;
  validation_errors: string | null;
  reviewed_at: string | null;
}

interface UploadDetail {
  upload: {
    id: number;
    file_name: string;
    file_type: string;
    processing_status: string;
    total_pages: number | null;
    extracted_count: number;
    matched_count: number;
    unmatched_count: number;
    duplicate_count: number;
    invalid_count: number;
    manual_review_count: number;
    error_message: string | null;
  };
}

interface Draft {
  text: string;
  status: string;
}

export function ImportReviewPage({ uploadId, onBack }: { uploadId: number; onBack: () => void }) {
  const [detail, setDetail] = useState<UploadDetail | null>(null);
  const [records, setRecords] = useState<ImportRecord[]>([]);
  const [drafts, setDrafts] = useState<Record<number, Draft>>({});
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [confirmApply, setConfirmApply] = useState(false);

  const load = useCallback(async () => {
    setError(null);
    try {
      const [uploadDetail, result] = await Promise.all([
        apiFetch<UploadDetail>(`/api/admin/uploads/${uploadId}`),
        apiFetch<{ items: ImportRecord[] }>(`/api/admin/imports/${uploadId}?limit=200`)
      ]);
      setDetail(uploadDetail);
      setRecords(result.items);
      setDrafts(
        Object.fromEntries(
          result.items.map((record) => [
            record.id,
            { text: JSON.stringify(JSON.parse(record.corrected_data_json || record.extracted_data_json), null, 2), status: record.validation_status }
          ])
        )
      );
    } catch (caught) {
      setError(errorMessage(caught));
    }
  }, [uploadId]);

  useEffect(() => {
    void load();
  }, [load]);

  const saveRecord = async (record: ImportRecord) => {
    const draft = drafts[record.id];
    setBusy(true);
    setError(null);
    try {
      const corrected = JSON.parse(draft.text) as Record<string, unknown>;
      await apiFetch(`/api/admin/import-records/${record.id}`, {
        method: 'PATCH',
        body: { corrected_data: corrected, validation_status: draft.status }
      });
      setNotice('Record saved.');
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const approveValid = async () => {
    setBusy(true);
    setError(null);
    try {
      const valid = records.filter((record) => record.validation_status === 'valid');
      for (const record of valid) {
        const draft = drafts[record.id];
        await apiFetch(`/api/admin/import-records/${record.id}`, {
          method: 'PATCH',
          body: { corrected_data: JSON.parse(draft.text), validation_status: 'approved' }
        });
      }
      setNotice(`${valid.length} reviewed record(s) approved.`);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const apply = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ applied: number }>(`/api/admin/imports/${uploadId}/approve`, { method: 'POST' });
      setNotice(`${result.applied} record(s) saved as unpublished. Publish from the Publication page when ready.`);
      setConfirmApply(false);
      await load();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const upload = detail?.upload;
  return (
    <div>
      <button type="button" className="btn-quiet mb-4" onClick={onBack}>
        <ArrowLeft size={13} aria-hidden="true" /> Back to uploads
      </button>
      <PageHeading
        title="Review extracted records"
        description={upload ? `${upload.file_name} · ${upload.file_type} · ${upload.total_pages ?? '?'} pages` : 'Loading upload…'}
        action={
          <button type="button" className="btn-primary" onClick={() => setConfirmApply(true)} disabled={busy}>
            <CheckCircle2 size={15} aria-hidden="true" /> Apply approved records
          </button>
        }
      />

      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      {notice && <div className="mt-6"><Notice tone="success">{notice}</Notice></div>}

      {upload && (
        <div className="mt-7 grid grid-cols-2 gap-px border border-line bg-line sm:grid-cols-4 lg:grid-cols-7">
          {[
            ['Extracted', upload.extracted_count],
            ['Matched', upload.matched_count],
            ['Unmatched', upload.unmatched_count],
            ['Duplicates', upload.duplicate_count],
            ['Invalid', upload.invalid_count],
            ['Manual review', upload.manual_review_count],
            ['Status', upload.processing_status]
          ].map(([label, value]) => (
            <div key={String(label)} className="bg-white px-3 py-4">
              <div className="label-caps">{label}</div>
              <div className="mt-1 font-display text-lg text-green">{String(value)}</div>
            </div>
          ))}
        </div>
      )}

      <div className="mt-6 flex items-center justify-between gap-4">
        <p className="text-xs leading-relaxed text-muted">
          Correct the JSON where extraction was uncertain, choose a status, then save. Only records marked
          <span className="font-mono text-ink"> approved </span> are applied — nothing is published automatically.
        </p>
        <button type="button" className="btn-secondary" onClick={() => void approveValid()} disabled={busy}>
          <CheckCheck size={14} aria-hidden="true" /> Approve all valid
        </button>
      </div>

      <div className="mt-5 space-y-4">
        {records.map((record, index) => {
          const draft = drafts[record.id];
          if (!draft) return null;
          return (
            <section key={record.id} className="border border-line bg-white p-5">
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-3">
                <div>
                  <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">Record {index + 1} · {record.record_type}</div>
                  <div className="mt-1 text-xs text-ink">{record.source_line || 'No source line captured'}</div>
                </div>
                <span className={`px-2 py-1 font-mono text-[10px] uppercase tracking-[0.1em] ${
                  record.validation_status === 'approved' ? 'bg-green text-paper' :
                  record.validation_status === 'valid' ? 'bg-paperDeep text-green' : 'bg-accent/10 text-accent'
                }`}>
                  {record.validation_status}
                </span>
              </div>
              {record.validation_errors && (
                <p className="mt-3 text-xs text-accent">{JSON.parse(record.validation_errors).join(' · ')}</p>
              )}
              <div className="mt-4 grid gap-4 lg:grid-cols-[minmax(0,1fr)_180px]">
                <label className="block">
                  <span className="label-caps">Corrected data (JSON)</span>
                  <textarea
                    className="field-plain mt-2 min-h-[150px] font-mono text-xs"
                    value={draft.text}
                    onChange={(event) => setDrafts((current) => ({ ...current, [record.id]: { ...draft, text: event.target.value } }))}
                    spellCheck={false}
                  />
                </label>
                <div>
                  <label className="block">
                    <span className="label-caps">Status</span>
                    <select
                      className="field-plain mt-2"
                      value={draft.status}
                      onChange={(event) => setDrafts((current) => ({ ...current, [record.id]: { ...draft, status: event.target.value } }))}
                    >
                      {['pending', 'valid', 'invalid', 'duplicate', 'unmatched', 'approved', 'rejected'].map((status) => (
                        <option key={status} value={status}>{status}</option>
                                                                        ))}
                    </select>
                  </label>
                  <button type="button" className="btn-secondary mt-4 w-full" onClick={() => void saveRecord(record)} disabled={busy}>
                    Save record
                  </button>
                </div>
              </div>
            </section>
          );
        })}
        {!records.length && <p className="border border-line bg-white px-4 py-10 text-center text-sm text-muted">No extracted records to review.</p>}
      </div>

      <ConfirmDialog
        open={confirmApply}
        title="Apply approved records?"
        description="Approved records will be saved in D1 as unpublished. You must publish them explicitly from the Publication page."
        confirmLabel="Apply records"
        onCancel={() => setConfirmApply(false)}
        onConfirm={() => void apply()}
      />
    </div>
  );
}
