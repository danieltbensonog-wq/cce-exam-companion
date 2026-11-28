import { useState, type FormEvent } from 'react';
import { ArrowRight, LockKeyhole, Smartphone } from 'lucide-react';
import { Brand } from '../components/Brand';
import { Notice } from '../components/Notice';
import { branding } from '../config/branding';

interface RegistrationScreenProps {
  loading: boolean;
  error: string | null;
  changing: boolean;
  onSubmit: (value: string) => void;
  onCancelChange?: () => void;
}

export function RegistrationScreen({ loading, error, changing, onSubmit, onCancelChange }: RegistrationScreenProps) {
  const [value, setValue] = useState('');

  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = value.trim().toUpperCase();
    if (normalized) onSubmit(normalized);
  };

  return (
    <div className="min-h-screen bg-paper">
      <header className="border-b border-line bg-white/70">
        <div className="mx-auto flex max-w-page flex-wrap items-center justify-between gap-4 px-5 py-5 sm:px-8">
          <Brand />
          <a href={branding.website} target="_blank" rel="noreferrer" className="font-mono text-[10px] uppercase tracking-[0.16em] text-muted hover:text-green">
            cce.edu.in ↗
          </a>
        </div>
      </header>

      <main className="mx-auto grid max-w-page gap-12 px-5 py-10 sm:px-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,0.85fr)] lg:py-16">
        <section>
          <p className="label-caps">Office of the Examination Cell</p>
          <h1 className="mt-5 max-w-xl font-display text-4xl leading-[1.08] text-green sm:text-5xl">
            {branding.appName}
          </h1>
          <p className="mt-5 max-w-lg text-[15px] leading-relaxed text-muted">
            Your published examination timetable and seating arrangement, brought together in one calm place. Enter your
            registration number once on this device; after that, open the app to see the latest information automatically.
          </p>

          <div className="mt-10 flex flex-wrap gap-x-8 gap-y-3 border-t border-line pt-5 font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
            <span>No account</span>
            <span>No password</span>
            <span>Live from Exam Cell</span>
          </div>
        </section>

        <section className="surface p-6 sm:p-8" aria-labelledby="setup-heading">
          <div className="flex items-start justify-between gap-4">
            <div>
              <p className="label-caps">{changing ? 'Change registration' : 'One-time setup'}</p>
              <h2 id="setup-heading" className="mt-2 font-display text-2xl text-green">
                {changing ? 'Use a different number' : 'Find your examinations'}
              </h2>
            </div>
            <Smartphone size={22} className="mt-1 text-green/60" aria-hidden="true" />
          </div>

          {error && (
            <div className="mt-6">
              <Notice tone="error">{error}</Notice>
            </div>
          )}

          <form onSubmit={submit} className="mt-7">
            <label htmlFor="registration-number" className="label-caps block">
              Registration number
            </label>
            <input
              id="registration-number"
              className="field mt-2"
              value={value}
              onChange={(event) => setValue(event.target.value)}
              placeholder="e.g. DEMO-CSE-001"
              autoCapitalize="characters"
              autoCorrect="off"
              spellCheck={false}
              autoComplete="off"
              required
              disabled={loading}
            />
            <button type="submit" className="btn-primary mt-5 w-full" disabled={loading || !value.trim()}>
              {loading ? 'Checking…' : 'Continue'}
              {!loading && <ArrowRight size={16} aria-hidden="true" />}
            </button>
          </form>

          {onCancelChange && (
            <button type="button" className="btn-quiet mt-4" onClick={onCancelChange}>
              Cancel and keep the saved number
            </button>
          )}

          <div className="mt-7 flex gap-3 border-t border-line pt-5 text-xs leading-relaxed text-muted">
            <LockKeyhole size={15} className="mt-0.5 shrink-0 text-green/70" aria-hidden="true" />
            <p>
              Your registration number is kept only on this device as a convenience. It is not a password, and examination
              results are never stored in your browser.
            </p>
          </div>
        </section>
      </main>

      <footer className="border-t border-line px-5 py-6 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-muted">
        {branding.collegeName} · {branding.location}
      </footer>
    </div>
  );
}
