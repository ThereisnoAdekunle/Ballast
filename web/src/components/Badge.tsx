import type { ReactNode } from 'react';
import type { SignalStatus, Verdict } from '@core/types';

export type BadgeTone = 'ok' | 'warn' | 'block' | 'neutral';

const TONES: Record<BadgeTone, string> = {
  ok: 'bg-[var(--ok-bg)] text-[var(--ok)]',
  warn: 'bg-[var(--warn-bg)] text-[var(--warn)]',
  block: 'bg-[var(--block-bg)] text-[var(--block)]',
  neutral: 'bg-[var(--raised)] text-[var(--muted)]',
};

export function verdictTone(verdict: Verdict): BadgeTone {
  switch (verdict) {
    case 'CLEAR':
      return 'ok';
    case 'WARN':
      return 'warn';
    case 'BLOCK':
      return 'block';
    case 'UNAVAILABLE':
      return 'neutral';
  }
}

export function statusTone(status: SignalStatus): BadgeTone {
  switch (status) {
    case 'OK':
      return 'ok';
    case 'WARN':
      return 'warn';
    case 'RISK':
      return 'block';
    case 'UNAVAILABLE':
      return 'neutral';
  }
}

export function Badge({
  tone,
  children,
  className = '',
}: {
  tone: BadgeTone;
  children: ReactNode;
  className?: string;
}) {
  return (
    <span
      className={`inline-flex items-center rounded-[var(--radius-s)] px-2 py-0.5 text-[11px] font-medium uppercase tracking-wide ${TONES[tone]} ${className}`}
    >
      {children}
    </span>
  );
}
