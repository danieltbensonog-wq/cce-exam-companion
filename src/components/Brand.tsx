import { useState } from 'react';
import { branding } from '../config/branding';

interface BrandProps {
  compact?: boolean;
  light?: boolean;
}

export function Brand({ compact = false, light = false }: BrandProps) {
  const [logoState, setLogoState] = useState<'loading' | 'ready' | 'missing'>('loading');
  const showLogo = logoState === 'ready';

  return (
    <div className="flex items-center gap-3.5">
      <div
        className={`relative flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden border text-[13px] font-semibold tracking-tight ${
          light ? 'border-paper/40 text-paper' : 'border-green/30 text-green'
        }`}
        aria-hidden="true"
      >
        {showLogo ? (
          <img src={branding.logoUrl} alt="" className="h-full w-full object-contain p-0.5" />
        ) : (
          <span>{branding.shortName}</span>
        )}
        {logoState === 'loading' && (
          <img
            src={branding.logoUrl}
            alt=""
            className="absolute h-0 w-0 opacity-0"
            onLoad={() => setLogoState('ready')}
            onError={() => setLogoState('missing')}
          />
        )}
      </div>
      <div className="leading-tight">
        <div className={`font-display text-[15px] ${light ? 'text-paper' : 'text-green'}`}>{branding.collegeName}</div>
        {!compact && (
          <div className={`mt-0.5 font-mono text-[10px] uppercase tracking-[0.16em] ${light ? 'text-paper/65' : 'text-muted'}`}>
            {branding.location}
          </div>
        )}
      </div>
    </div>
  );
}
