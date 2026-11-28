import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Pencil, Plus, Search, Trash2 } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import type { ListResponse } from '../lib/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { Notice } from '../components/Notice';
import { PageHeading } from './DashboardPage';
import type { FieldConfig, ResourcePageConfig } from './resourceConfigs';

interface ResourcePageProps {
  config: ResourcePageConfig;
  canManage: boolean;
}

type Row = Record<string, unknown>;

const numericFields = new Set(['course_id', 'semester_id', 'student_id', 'subject_id', 'exam_session_id', 'semester_number']);

export function ResourcePage({ config, canManage }: ResourcePageProps) {
  const [rows, setRows] = useState<Row[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [offset, setOffset] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<Row | 'new' | null>(null);
  const [deleting, setDeleting] = useState<Row | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ limit: '30', offset: String(offset) });
      if (search) params.set('q', search);
      const result = await apiFetch<ListResponse<Row>>(`${config.endpoint}?${params}`);
      setRows(result.items);
      setTotal(result.total);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  }, [config.endpoint, offset, search]);

  useEffect(() => {
    void load();
  }, [load]);

  const remove = async () => {
    if (!deleting) return;
    setSaving(true);
    try {
      await apiFetch(`${config.endpoint}/${deleting.id}`, { method: 'DELETE' });
      setDeleting(null);
      await load();
    } catch (caught) {
      setFormError(errorMessage(caught));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div>
      <PageHeading
        title={config.title}
        description={config.description}
        action={
          canManage && (
            <button type="button" className="btn-primary" onClick={() => { setFormError(null); setEditing('new'); }}>
              <Plus size={15} aria-hidden="true" /> Add record
            </button>
          )
        }
      />

      <div className="mt-7 flex flex-wrap items-center justify-between gap-3">
        <div className="relative w-full max-w-sm">
          <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-muted" aria-hidden="true" />
          <input
            type="search"
            className="field-plain w-full !pl-9"
            placeholder={config.searchPlaceholder}
            value={search}
            onChange={(event) => {
              setSearch(event.target.value);
              setOffset(0);
            }}
          />
        </div>
        <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-muted">{total} record{total === 1 ? '' : 's'}</div>
      </div>

      {error && <div className="mt-5"><Notice tone="error">{error}</Notice></div>}
      {formError && <div className="mt-5"><Notice tone="error">{formError}</Notice></div>}

      <div className="mt-5 overflow-x-auto border border-line bg-white">
        {loading ? (
          <p className="px-4 py-8 text-sm text-muted">Loading records…</p>
        ) : rows.length ? (
          <table className="w-full min-w-[720px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-line bg-paperDeep/60 font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
                {config.columns.map((column) => (
                  <th key={column.key} className="whitespace-nowrap px-3 py-2.5 font-medium">{column.label}</th>
                ))}
                {canManage && <th className="px-3 py-2.5 text-right font-medium">Actions</th>}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={String(row.id)} className="border-b border-line/70 last:border-0 hover:bg-paper/60">
                  {config.columns.map((column) => (
                    <td key={column.key} className="px-3 py-2.5 align-top text-ink">
                      {column.render ? column.render(row) : String(row[column.key] ?? '—')}
                    </td>
                  ))}
                  {canManage && (
                    <td className="whitespace-nowrap px-3 py-2.5 text-right">
                      <button type="button" className="btn-quiet" onClick={() => { setFormError(null); setEditing(row); }}>
                        <Pencil size={13} aria-hidden="true" /> Edit
                      </button>
                      {config.deletable && (
                        <button type="button" className="btn-quiet text-accent" onClick={() => setDeleting(row)}>
                          <Trash2 size={13} aria-hidden="true" /> {['courses', 'semesters', 'students', 'subjects'].includes(config.path) ? 'Disable' : 'Delete'}
                        </button>
                      )}
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="px-4 py-10 text-center text-sm text-muted">No records found. Add a record to get started.</p>
        )}
      </div>

      <div className="mt-4 flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.12em] text-muted">
        <button type="button" className="btn-quiet" disabled={offset === 0} onClick={() => setOffset(Math.max(0, offset - 30))}>Previous</button>
        <span>Offset {offset + 1}–{Math.min(offset + 30, total)}</span>
        <button type="button" className="btn-quiet" disabled={offset + 30 >= total} onClick={() => setOffset(offset + 30)}>Next</button>
      </div>

      {editing && (
        <ResourceForm
          config={config}
          row={editing === 'new' ? null : editing}
          saving={saving}
          error={formError}
          onCancel={() => setEditing(null)}
          onSubmit={async (payload) => {
            setSaving(true);
            setFormError(null);
            try {
              if (editing === 'new') await apiFetch(config.endpoint, { method: 'POST', body: payload });
              else await apiFetch(`${config.endpoint}/${editing.id}`, { method: 'PATCH', body: payload });
              setEditing(null);
              await load();
            } catch (caught) {
              setFormError(errorMessage(caught));
            } finally {
              setSaving(false);
            }
          }}
        />
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title={config.deletable && ['courses', 'semesters', 'students', 'subjects'].includes(config.path) ? 'Disable this record?' : 'Delete this record?'}
        description="This change is recorded in the audit log. Existing published examination information will not be removed."
        confirmLabel={config.deletable && ['courses', 'semesters', 'students', 'subjects'].includes(config.path) ? 'Disable' : 'Delete'}
        destructive
        onCancel={() => setDeleting(null)}
        onConfirm={() => void remove()}
      />
    </div>
  );
}

interface ResourceFormProps {
  config: ResourcePageConfig;
  row: Row | null;
  saving: boolean;
  error: string | null;
  onCancel: () => void;
  onSubmit: (payload: Row) => Promise<void>;
}

function ResourceForm({ config, row, saving, error, onCancel, onSubmit }: ResourceFormProps) {
  const [values, setValues] = useState<Row>(() => {
    const initial: Row = {};
    for (const field of config.fields) {
      initial[field.name] = row ? (row[field.name] ?? '') : field.type === 'checkbox' ? false : '';
    }
    return initial;
  });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const payload: Row = {};
    for (const field of config.fields) {
      const value = values[field.name];
      if (field.type === 'checkbox') {
        payload[field.name] = Boolean(value);
      } else if (value === '') {
        // Optional selects and empty text inputs must be omitted, not sent as null:
        // server-side enums are optional but not nullable.
        continue;
      } else if (numericFields.has(field.name)) {
        payload[field.name] = Number(value);
      } else {
        payload[field.name] = value;
      }
    }
    void onSubmit(payload);
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-ink/30" role="presentation" onMouseDown={onCancel}>
      <form
        className="h-full w-full max-w-lg overflow-y-auto border-l border-line bg-white p-6 sm:p-8"
        onSubmit={submit}
        role="dialog"
        aria-modal="true"
        aria-label={row ? `Edit ${config.title}` : `Add ${config.title}`}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <p className="label-caps">{row ? 'Edit record' : 'New record'}</p>
        <h2 className="mt-2 font-display text-2xl text-green">{row ? `Edit ${config.title}` : `Add ${config.title}`}</h2>
        {error && <div className="mt-5"><Notice tone="error">{error}</Notice></div>}
        <div className="mt-7 space-y-5">
          {config.fields.map((field) => (
            <FormField
              key={field.name}
              field={field}
              value={values[field.name]}
              onChange={(value) => setValues((current) => ({ ...current, [field.name]: value }))}
            />
          ))}
        </div>
        <div className="mt-8 flex justify-end gap-3 border-t border-line pt-5">
          <button type="button" className="btn-secondary" onClick={onCancel}>Cancel</button>
          <button type="submit" className="btn-primary" disabled={saving}>{saving ? 'Saving…' : 'Save record'}</button>
        </div>
      </form>
    </div>
  );
}

function FormField({ field, value, onChange }: { field: FieldConfig; value: unknown; onChange: (value: unknown) => void }) {
  const [options, setOptions] = useState<Array<{ value: string; label: string }>>([]);

  useEffect(() => {
    if (!field.optionsEndpoint) {
      setOptions(field.selectOptions || []);
      return;
    }
    apiFetch<ListResponse<Row>>(field.optionsEndpoint)
      .then((result) =>
        setOptions(
          result.items.map((row) => ({
            value: String(row.id),
            label: field.optionLabel ? field.optionLabel(row) : String(row.id)
          }))
        )
      )
      .catch(() => setOptions([]));
  }, [field]);

  if (field.type === 'checkbox') {
    return (
      <label className="flex items-center gap-3 text-sm text-ink">
        <input
          type="checkbox"
          className="h-4 w-4 accent-[#123B32]"
          checked={Boolean(value)}
          onChange={(event) => onChange(event.target.checked)}
        />
        {field.label}
      </label>
    );
  }

  if (field.type === 'select') {
    return (
      <label className="block">
        <span className="label-caps">{field.label}</span>
        <select
          className="field-plain mt-2"
          value={String(value ?? '')}
          onChange={(event) => onChange(event.target.value)}
          required={field.required}
        >
          <option value="">Select…</option>
          {options.map((option) => (
            <option key={option.value} value={option.value}>{option.label}</option>
          ))}
        </select>
      </label>
    );
  }

  if (field.type === 'textarea') {
    return (
      <label className="block">
        <span className="label-caps">{field.label}</span>
        <textarea
          className="field-plain mt-2 min-h-[90px] resize-y"
          value={String(value ?? '')}
          onChange={(event) => onChange(event.target.value)}
          required={field.required}
        />
      </label>
    );
  }

  return (
    <label className="block">
      <span className="label-caps">{field.label}</span>
      <input
        className="field-plain mt-2"
        type={field.type}
        value={String(value ?? '')}
        onChange={(event) => onChange(event.target.value)}
        required={field.required}
      />
    </label>
  );
}
