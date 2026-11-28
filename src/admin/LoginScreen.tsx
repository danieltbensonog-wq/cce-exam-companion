import { useState, type FormEvent } from 'react';
import { ShieldCheck } from 'lucide-react';
import { Brand } from '../components/Brand';
import { Notice } from '../components/Notice';
import { apiFetch, errorMessage } from '../lib/api';
import { branding } from '../config/branding';
import type { AdminUser, LoginResponse } from '../lib/types';

interface LoginScreenProps {
  onLogin: (admin: AdminUser) => void;
}

const ERROR_MESSAGES: Record<string, string> = {
  google_denied: 'Google sign-in was cancelled.',
  invalid_oauth: 'The sign-in request expired. Please try again.',
  token_failed: 'Google could not complete the sign-in. Please try again.',
  userinfo_failed: 'Google account details could not be read. Please try again.',
  email_not_verified: 'Your Google email address is not verified.',
  domain_not_allowed: 'Use your authorised college Google account.',
  not_authorized: 'This Google account is not listed as an Exam Cell administrator.'
};

export function LoginScreen({ onLogin }: LoginScreenProps) {
  const params = new URLSearchParams(window.location.search);
  const challenge = params.get('mfa_challenge') || '';
  const [code, setCode] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(() => {
    const code = params.get('error');
    return code ? ERROR_MESSAGES[code] || 'Sign-in could not be completed.' : null;
  });

  const submitMfa = async (event: FormEvent) => {
    event.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<LoginResponse>('/api/admin/auth/mfa-verify', {
        method: 'POST',
        body: { challenge, code }
      });
      if (!result.admin) throw new Error('Verification could not be completed.');
      window.history.replaceState({}, '', '/admin');
      onLogin(result.admin);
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

      <main className="mx-auto flex max-w-page flex-col gap-10 px-5 py-12 sm:px-8 lg:flex-row lg:py-20">
        <section className="lg:w-1/2">
          <p className="label-caps">Restricted area</p>
          <h1 className="mt-5 font-display text-4xl leading-tight text-green">Examination Cell portal</h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-muted">
            Manage courses, publish timetables and seating arrangements, and review every change through a complete audit
            trail. Access is limited to authorised college staff.
          </p>
          <div className="mt-10 max-w-md border-l-2 border-green/30 pl-5 text-sm leading-relaxed text-muted">
            Student registration numbers never grant access to this portal. Staff sign in only with their authorised Google account.
          </div>
        </section>

        <section className="surface w-full max-w-md p-6 sm:p-8 lg:ml-auto" aria-labelledby="admin-login-heading">
          <div className="flex items-center gap-3">
            <ShieldCheck size={20} className="text-green" aria-hidden="true" />
            <h2 id="admin-login-heading" className="font-display text-2xl text-green">
              Staff sign in
            </h2>
          </div>

          {error && (
            <div className="mt-6">
              <Notice tone="error">{error}</Notice>
            </div>
          )}

          {challenge ? (
            <form onSubmit={submitMfa} className="mt-7">
              <p className="text-sm leading-relaxed text-muted">Enter the 6-digit code from your authenticator app.</p>
              <label className="label-caps mt-5 block" htmlFor="mfa-code">
                Verification code
              </label>
              <input
                id="mfa-code"
                className="field mt-2 !text-center !tracking-[0.3em]"
                value={code}
                onChange={(event) => setCode(event.target.value)}
                inputMode="numeric"
                autoComplete="one-time-code"
                maxLength={6}
                placeholder="000000"
                required
              />
              <button type="submit" className="btn-primary mt-5 w-full" disabled={loading}>
                {loading ? 'Verifying…' : 'Verify and continue'}
              </button>
            </form>
          ) : (
            <>
              <p className="mt-6 text-sm leading-relaxed text-muted">
                Use the Google account that has been added to the Exam Cell administrator list.
              </p>
              <a href="/api/admin/auth/google/start" className="btn-primary mt-7 block w-full text-center">
                Continue with Google
              </a>
              <p className="mt-4 text-xs leading-relaxed text-muted">
                Password sign-in is disabled. Students do not use this portal.
              </p>
            </>
          )}
        </section>
      </main>

      <footer className="border-t border-line px-5 py-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        {branding.collegeName} · Authorised use only
      </footer>
    </div>
  );
}
