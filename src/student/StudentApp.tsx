import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, WifiOff } from 'lucide-react';
import { apiFetch, ApiClientError, errorMessage } from '../lib/api';
import { clearRegistrationNumber, getSavedRegistrationNumber, saveRegistrationNumber } from '../lib/registrationStore';
import type { PublicationStatusResponse, StudentLookupResponse } from '../lib/types';
import { ConfirmDialog } from '../components/ConfirmDialog';
import { InstallPrompt } from '../components/InstallPrompt';
import { UpdateNotice } from '../components/UpdateNotice';
import { validateKtuRegistrationNumber } from '../../shared/ktu';
import { Dashboard } from './Dashboard';
import { RegistrationScreen } from './RegistrationScreen';

const POLL_INTERVAL_MS = 60_000;

export function StudentApp() {
  const [registrationNumber, setRegistrationNumber] = useState<string | null>(null);
  const [data, setData] = useState<StudentLookupResponse | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [changing, setChanging] = useState(false);
  const [confirmClear, setConfirmClear] = useState(false);
  const mounted = useRef(true);
  const dataRef = useRef<StudentLookupResponse | null>(null);

  const lookup = useCallback(async (value: string, options: { save: boolean; silent?: boolean } = { save: true }) => {
    if (dataRef.current) setRefreshing(true);
    else if (!options.silent) setLoading(true);
    setError(null);
    setOffline(false);
    // A normal request never shows old results. A silent version poll keeps the current
    // data visible until the authoritative response arrives, avoiding a blank flash.
    if (!options.silent) {
      dataRef.current = null;
      setData(null);
    }

    try {
      const result = await apiFetch<StudentLookupResponse>('/api/student/lookup', {
        method: 'POST',
        body: { registration_number: value }
      });
      if (!mounted.current) return;
      if (options.save) {
        await saveRegistrationNumber(value);
        setRegistrationNumber(value);
      }
      dataRef.current = result;
      setData(result);
      setChanging(false);
    } catch (caught) {
      if (!mounted.current) return;
      const apiError = caught instanceof ApiClientError ? caught : null;
      const isOffline = apiError?.isOffline || !navigator.onLine;
      setOffline(isOffline);
      setError(
        isOffline
          ? 'You are offline. The latest examination information cannot be retrieved right now.'
          : apiError?.status === 404
            ? 'No published examination information was found for that registration number. Check the number or contact the Exam Cell.'
            : errorMessage(caught)
      );
      if (apiError?.status === 404) {
        // A missing publication is authoritative even during a silent poll.
        dataRef.current = null;
        setData(null);
        if (options.save) {
          await clearRegistrationNumber();
          setRegistrationNumber(null);
          setChanging(false);
        }
      }
    } finally {
      if (mounted.current) {
        setLoading(false);
        setRefreshing(false);
      }
    }
  }, []);

  useEffect(() => {
    mounted.current = true;
    (async () => {
      const saved = await getSavedRegistrationNumber();
      if (!mounted.current) return;
      setRegistrationNumber(saved);
      if (saved) await lookup(saved, { save: false });
      else setLoading(false);
    })();
    return () => {
      mounted.current = false;
    };
  }, [lookup]);

  const checkPublicationVersion = useCallback(async () => {
    const current = dataRef.current;
    if (!current) return;
    try {
      const status = await apiFetch<PublicationStatusResponse>('/api/student/publication-status');
      const changed = !status.publication || status.publication.id !== current.publication.id;
      if (changed && registrationNumber) {
        await lookup(registrationNumber, { save: false, silent: true });
      }
    } catch {
      // Version checks are best-effort. The next manual refresh or app open remains authoritative.
    }
  }, [registrationNumber, lookup]);

  useEffect(() => {
    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible') void checkPublicationVersion();
    }, POLL_INTERVAL_MS);
    const onVisible = () => {
      if (document.visibilityState === 'visible') void checkPublicationVersion();
    };
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [checkPublicationVersion]);

  const submitRegistration = (value: string) => {
    const validation = validateKtuRegistrationNumber(value);
    if (!validation.valid) {
      setError(validation.error || 'Enter a valid KTU registration number.');
      return;
    }
    void lookup(validation.normalized, { save: true });
  };

  const clearAll = async () => {
    await clearRegistrationNumber();
    setRegistrationNumber(null);
    dataRef.current = null;
    setData(null);
    setError(null);
    setOffline(false);
    setChanging(false);
    setConfirmClear(false);
  };

  if (!registrationNumber || changing) {
    return (
      <>
        <RegistrationScreen
          loading={loading || refreshing}
          error={error}
          changing={changing}
          onSubmit={submitRegistration}
          onCancelChange={changing && data ? () => { setChanging(false); setError(null); } : undefined}
        />
        <InstallPrompt />
        <UpdateNotice />
      </>
    );
  }

  return (
    <>
      {data ? (
        <Dashboard
          data={data}
          refreshing={refreshing}
          onRefresh={() => void lookup(registrationNumber, { save: false })}
          onChange={() => {
            dataRef.current = null;
            setData(null);
            setChanging(true);
            setError(null);
          }}
          onClear={() => setConfirmClear(true)}
        />
      ) : (
        <LoadingOrError
          loading={loading || refreshing}
          error={error}
          offline={offline}
          onRetry={() => void lookup(registrationNumber, { save: false })}
          onChange={() => {
            setChanging(true);
            setError(null);
          }}
        />
      )}
      <InstallPrompt />
      <UpdateNotice />
      <ConfirmDialog
        open={confirmClear}
        title="Clear saved registration number?"
        description="This removes the number from this device and clears the examination information from memory. You will need to enter the number again to see your details."
        confirmLabel="Clear number"
        destructive
        onCancel={() => setConfirmClear(false)}
        onConfirm={() => void clearAll()}
      />
    </>
  );
}

interface LoadingOrErrorProps {
  loading: boolean;
  error: string | null;
  offline: boolean;
  onRetry: () => void;
  onChange: () => void;
}

function LoadingOrError({ loading, error, offline, onRetry, onChange }: LoadingOrErrorProps) {
  return (
    <div className="flex min-h-screen items-center justify-center bg-paper px-5">
      <div className="w-full max-w-md border border-line bg-white px-6 py-8 text-center">
        {loading ? (
          <>
            <div className="mx-auto h-8 w-8 animate-spin border-2 border-line border-t-green" aria-hidden="true" />
            <p className="mt-5 font-display text-xl text-green">Retrieving your examinations…</p>
            <p className="mt-2 text-xs text-muted">Fetching the latest published information from the Exam Cell.</p>
          </>
        ) : (
          <>
            {offline ? <WifiOff size={26} className="mx-auto text-accent" aria-hidden="true" /> : <AlertCircle size={26} className="mx-auto text-accent" aria-hidden="true" />}
            <p className="mt-4 font-display text-xl text-green">{offline ? 'You are offline' : 'Unable to load'}</p>
            <p className="mt-2 text-sm leading-relaxed text-muted">{error}</p>
            <div className="mt-6 flex justify-center gap-3">
              <button type="button" className="btn-primary" onClick={onRetry}>
                Retry
              </button>
              <button type="button" className="btn-secondary" onClick={onChange}>
                Change number
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
