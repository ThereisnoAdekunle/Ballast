import type { Signal } from '@core/types';
import { Badge, statusTone } from './Badge';

/** One row of the signals list: label, value, source and status. The status is always a word. */
export function SignalRow({ signal }: { signal: Signal }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-[var(--line)] py-3 last:border-b-0">
      <div className="min-w-0">
        <div className="text-sm font-medium">{signal.label}</div>
        <div className="mt-0.5 text-xs text-[var(--muted)]">
          {signal.source}
          {signal.fetchedAt ? ` · ${signal.fetchedAt}` : ''}
        </div>
        {signal.note && <div className="mt-1 text-xs text-[var(--muted)]">{signal.note}</div>}
      </div>
      <div className="flex shrink-0 flex-col items-end gap-1.5">
        <span className="mono text-sm">{signal.value}</span>
        <Badge tone={statusTone(signal.status)}>{signal.status}</Badge>
      </div>
    </div>
  );
}
