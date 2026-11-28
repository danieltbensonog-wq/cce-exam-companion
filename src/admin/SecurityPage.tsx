import { useState } from 'react';
import { ShieldCheck } from 'lucide-react';
import { apiFetch, errorMessage } from '../lib/api';
import { Notice } from '../components/Notice';
import { PageHeading } from './DashboardPage';

export function SecurityPage() {
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [setup, setSetup] = useState<{ secret: string; otpauthUri: string } | null>(null);
  const [mfaCode, setMfaCode] = useState('');
  const [disableCode, setDisableCode] = useState('');
  const [mfaEnabled, setMfaEnabled] = useState<boolean | null>(null);
  const [recoveryCodes, setRecoveryCodes] = useState<string[]>([]);

  const startMfa = async () => {
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ secret: string; otpauthUri: string }>('/api/admin/auth/mfa-setup');
      setSetup(result);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const enableMfa = async () => {
    if (!setup) return;
    setBusy(true);
    setError(null);
    try {
      const result = await apiFetch<{ recoveryCodes: string[] }>('/api/admin/auth/mfa-enable', {
        method: 'POST',
        body: { secret: setup.secret, code: mfaCode }
      });
      setRecoveryCodes(result.recoveryCodes);
      setSetup(null);
      setMfaCode('');
      setMfaEnabled(true);
      setMessage('MFA is enabled. Store the recovery codes below securely.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  const disableMfa = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch('/api/admin/auth/mfa-disable', { method: 'POST', body: { code: disableCode } });
      setMfaEnabled(false);
      setDisableCode('');
      setMessage('MFA has been disabled.');
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div>
      <PageHeading title="Security" description="Manage extra verification for your Google staff account." />
      {error && <div className="mt-6"><Notice tone="error">{error}</Notice></div>}
      {message && <div className="mt-6"><Notice tone="success">{message}</Notice></div>}

      <section className="mt-8 max-w-2xl border border-line bg-white p-5 sm:p-6">
        <div className="flex items-center gap-3">
          <ShieldCheck size={18} className="text-green" aria-hidden="true" />
          <h2 className="font-display text-xl text-green">Multi-factor authentication</h2>
        </div>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Staff sign in with Google. You may also require an authenticator code from this device after Google sign-in.
        </p>
        {mfaEnabled === true && (
          <div className="mt-5 space-y-4">
            <p className="text-sm text-ink">MFA is currently enabled for this account.</p>
            <label className="block">
              <span className="label-caps">Current code to disable</span>
              <input className="field mt-2 !text-center !tracking-[0.3em]" value={disableCode} onChange={(e) => setDisableCode(e.target.value)} maxLength={6} />
            </label>
            <button type="button" className="btn-secondary" onClick={() => void disableMfa()} disabled={busy}>Disable MFA</button>
          </div>
        )}
        {!setup && mfaEnabled !== true && (
          <button type="button" className="btn-secondary mt-6" onClick={() => void startMfa()} disabled={busy}>Set up MFA</button>
        )}
        {setup && (
          <div className="mt-6 space-y-4">
            <div className="border border-line bg-paper p-4">
              <div className="label-caps">Secret key</div>
              <div className="mt-1 break-all font-mono text-xs text-ink">{setup.secret}</div>
              <a href={setup.otpauthUri} className="mt-3 inline-block break-all font-mono text-[10px] text-green underline">Open authenticator link</a>
            </div>
            <label className="block">
              <span className="label-caps">6-digit code from your app</span>
              <input className="field mt-2 !text-center !tracking-[0.3em]" value={mfaCode} onChange={(e) => setMfaCode(e.target.value)} maxLength={6} />
            </label>
            <button type="button" className="btn-primary" onClick={() => void enableMfa()} disabled={busy}>Verify and enable</button>
          </div>
        )}
        {recoveryCodes.length > 0 && (
          <div className="mt-6 border border-accent/40 bg-accent/5 p-4">
            <div className="label-caps text-accent">Recovery codes — shown once</div>
            <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-xs text-ink">
              {recoveryCodes.map((code) => <li key={code}>{code}</li>)}
            </ul>
          </div>
        )}
      </section>
    </div>
  );
}
