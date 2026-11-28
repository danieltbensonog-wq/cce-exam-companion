import { useEffect, useState } from 'react';
import { Download, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export function InstallPrompt() {
  const [promptEvent, setPromptEvent] = useState<BeforeInstallPromptEvent | null>(null);
  const [visible, setVisible] = useState(false);

  useEffect(() => {
    const handler = (event: Event) => {
      event.preventDefault();
      setPromptEvent(event as BeforeInstallPromptEvent);
      setVisible(true);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (!promptEvent || !visible) return null;

  return (
    <div className="flex items-center justify-between gap-4 border-t border-line bg-paperDeep px-4 py-2.5 text-xs text-muted">
      <span>Install this app for quick access on your device.</span>
      <div className="flex items-center gap-1">
        <button
          type="button"
          className="btn-quiet text-green"
          onClick={async () => {
            await promptEvent.prompt();
            await promptEvent.userChoice;
            setVisible(false);
          }}
        >
          <Download size={13} aria-hidden="true" /> Install
        </button>
        <button type="button" className="btn-quiet" aria-label="Dismiss install suggestion" onClick={() => setVisible(false)}>
          <X size={13} aria-hidden="true" />
        </button>
      </div>
    </div>
  );
}
