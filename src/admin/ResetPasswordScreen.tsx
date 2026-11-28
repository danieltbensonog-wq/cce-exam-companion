import { useState, type FormEvent } from 'react';
import { Brand } from '../components/Brand';
import { Notice } from '../components/Notice';
import { apiFetch, errorMessage } from '../lib/api';

interface ResetPasswordScreenProps {
  onDone: () => void;
}

export function ResetPasswordScreen({ onDone }: ResetPasswordScreenProps) {
  const [token, setToken] = useState(new URLSearchParams(window.location.search).get('token') || '');
  const [password, setPassword] = useState('');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<{ message: string }>('/api/admin/auth/password-reset/confirm', {
        method: 'POST',
        body: { token, new_password: password }
      });
      setMessage(result.message);
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white/70">
        <div className="mx-auto max-w-page px-5 py-5 sm:px-8">
          <Brand />
        </div>
      </header>
      <main className="mx-auto max-w-md px-5 py-14">
        <div className="surface p-6 sm:p-8">
          <p className="label-caps">Account recovery</p>
          <h1 className="mt-3 font-display text-2xl text-green">Set a new password</h1>
          {error && <div className="mt-5"><Notice tone="error">{error}</Notice></div>}
          {message && <div className="mt-5"><Notice tone="success">{message}</Notice></div>}
          {!message && (
            <form onSubmit={submit} className="mt-7">
              <label className="label-caps block" htmlFor="reset-token">Reset token</label>
              <input id="reset-token" className="field-plain mt-2" value={token} onChange={(e) => setToken(e.target.value)} required />
              <label className="label-caps mt-5 block" htmlFor="new-password">New password (12+ characters)</label>
              <input
                id="new-password"
                type="password"
                className="field-plain mt-2"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                minLength={12}
                required
              />
              <button type="submit" className="btn-primary mt-6 w-full" disabled={loading}>
                {loading ? 'Updating…' : 'Update password'}
              </button>
            </form>
          )}
          <button type="button" className="btn-quiet mt-5" onClick={onDone}>Return to sign in</button>
        </div>
      </main>
    </div>
  );
}
