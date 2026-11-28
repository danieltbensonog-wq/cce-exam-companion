import { AlertTriangle, CheckCircle2, Info, WifiOff } from 'lucide-react';
import type { ReactNode } from 'react';

type Tone = 'error' | 'success' | 'info' | 'offline';

interface NoticeProps {
  tone: Tone;
  children: ReactNode;
  action?: ReactNode;
}

const icons = {
  error: AlertTriangle,
  success: CheckCircle2,
  info: Info,
  offline: WifiOff
};

const styles: Record<Tone, string> = {
  error: 'border-accent/40 bg-accent/5 text-accent',
  success: 'border-green/30 bg-green/5 text-green',
  info: 'border-line bg-white text-ink',
  offline: 'border-accent/40 bg-paperDeep text-ink'
};

export function Notice({ tone, children, action }: NoticeProps) {
  const Icon = icons[tone];
  return (
    <div className={`flex flex-wrap items-start gap-3 border px-4 py-3 text-sm ${styles[tone]}`} role={tone === 'error' ? 'alert' : 'status'}>
      <Icon size={17} className="mt-0.5 shrink-0" aria-hidden="true" />
      <div className="min-w-0 flex-1 leading-relaxed">{children}</div>
      {action}
    </div>
  );
}
