import { useEffect, useState } from 'react';
import { RefreshCw } from 'lucide-react';

export function UpdateNotice() {
  const [update, setUpdate] = useState<(() => Promise<void>) | null>(null);

  useEffect(() => {
    const handler = (event: Event) => {
      const detail = (event as CustomEvent<{ update?: () => Promise<void> }>).detail;
      setUpdate(detail?.update ?? (async () => { window.location.reload(); }));
    };
    window.addEventListener('sw-update-available', handler);
    return () => window.removeEventListener('sw-update-available', handler);
  }, []);

  if (!update) return null;

  return (
    <button
      type="button"
      className="flex w-full items-center justify-center gap-2 border-t border-line bg-green px-4 py-2.5 text-xs font-medium text-paper"
      onClick={() => void update()}
    >
      <RefreshCw size={13} aria-hidden="true" /> A new version is available. Tap to update.
    </button>
  );
}
