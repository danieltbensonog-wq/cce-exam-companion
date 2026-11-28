import { useEffect, useState } from 'react';
import { Search } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { formatDateTime } from '../lib/format';
import type { ListResponse } from '../lib/types';
import { Notice } from '../components/Notice';
import { PageHeading } from './DashboardPage';

interface AuditRow {
  id: number;
  action: string;
  entity_type: string;
  entity_id: string | null;
  details_json: string | null;
  ip_address: string | null;
  created_at: string;
  admin_name: string | null;
  admin_email: string | null;
}

export function AuditPage() {
  const [rows, setRows] = useState<AuditRow[]>([]);
  const [search, setSearch] = useState('');
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const params = new URLSearchParams({ limit: '100' });
    if (search) params.set('action', search.trim());
    apiFetch<ListResponse<AuditRow>>(`/api/admin/audit-logs?${params}`)
      .then((result) => setRows(result.items))
      .catch((caught) => setError(errorMessage(caught)));
  }, [search]);

  return (
    <div>
      <PageHeading title="Audit log" description="A complete record of administrative actions, including uploads, corrections, approvals and publications." />
      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      <div className="mt-7 relative w-full max-w-sm">
        <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
        <input
          type="search"
          className="field-plain w-full !pl-9"
          placeholder="Filter by exact action, e.g. publish"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
      </div>
      <div className="mt-5 overflow-x-auto border border-line bg-white">
        {rows.length ? (
          <table className="w-full min-w-[820px] text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-paperDeep/60 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                <th className="px-3 py-2.5 font-medium">When</th>
                <th className="px-3 py-2.5 font-medium">Staff member</th>
                <th className="px-3 py-2.5 font-medium">Action</th>
                <th className="px-3 py-2.5 font-medium">Entity</th>
                <th className="px-3 py-2.5 font-medium">Details</th>
                <th className="px-3 py-2.5 font-medium">IP</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.id} className="border-b border-line/70 last:border-0">
                  <td className="whitespace-nowrap px-3 py-2.5 font-mono text-[10px] text-muted">{formatDateTime(row.created_at)}</td>
                  <td className="px-3 py-2.5 text-ink">{row.admin_name || 'System'}</td>
                  <td className="px-3 py-2.5 text-xs text-green">{row.action.replace('_', ' ')}</td>
                  <td className="px-3 py-2.5 text-xs text-muted">{row.entity_type} {row.entity_id ? `· #${row.entity_id}` : ''}</td>
                  <td className="max-w-[280px] truncate px-3 py-2.5 font-mono text-[10px] text-muted" title={row.details_json || ''}>{row.details_json || '—'}</td>
                  <td className="px-3 py-2.5 font-mono text-[10px] text-muted">{row.ip_address || '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-4 py-10 text-center text-sm text-muted">No audit entries found.</p>
        )}
      </div>
    </div>
  );
}
