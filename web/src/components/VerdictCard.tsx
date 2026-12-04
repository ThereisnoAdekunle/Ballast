import type { RiskResult, Verdict } from '@core/types';
import { Badge, verdictTone } from './Badge';
import { pct, usd } from '../lib/format';

const HEADLINE: Record<Verdict, string> = {
  CLEAR: 'Within your limit',
  WARN: 'Above your limit',
  BLOCK: 'Far above your limit',
  UNAVAILABLE: 'No verdict yet',
};

const FRAME: Record<Verdict, string> = {
  CLEAR: 'border-[var(--ok)] bg-[var(--ok-bg)]',
  WARN: 'border-[var(--warn)] bg-[var(--warn-bg)]',
  BLOCK: 'border-[var(--block)] bg-[var(--block-bg)]',
  UNAVAILABLE: 'border-[var(--line)] bg-[var(--surface)]',
};

export function VerdictCard({
  result,
  onResize,
}: {
  result: RiskResult;
  onResize?: (sizeUsd: number) => void;
}) {
  const { verdict, exitCostPct, sizeUsd, limitPct, maxSafeSizeUsd } = result;
  const headline = HEADLINE[verdict];

  return (
    <section
      className={`rounded-[var(--radius-l)] border p-6 sm:p-6 ${FRAME[verdict]}`}
      aria-labelledby="verdict-headline"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 id="verdict-headline" className="text-xl font-medium sm:text-2xl">
              {headline}
            </h2>
            <Badge tone={verdictTone(verdict)}>{verdict}</Badge>
          </div>
          {exitCostPct !== null ? (
            <p className="mt-2 max-w-prose text-sm">
              Exiting {usd(sizeUsd)} would cost about{' '}
              <strong className="mono text-base">{pct(exitCostPct)}</strong> against the pool price.
              Your limit is {pct(limitPct, 0)}.
            </p>
          ) : (
            <p className="mt-2 max-w-prose text-sm text-[var(--muted)]">
              Tailguard does not have enough measured data to estimate this exit. It will not guess.
            </p>
          )}
        </div>

        {exitCostPct !== null && (
          <div className="text-right">
            <div className="mono text-3xl font-medium sm:text-4xl">{pct(exitCostPct)}</div>
            <div className="text-xs text-[var(--muted)]">
              {verdict === 'CLEAR' ? 'inside' : 'over'} {pct(limitPct, 0)} limit
            </div>
          </div>
        )}
      </div>

      {maxSafeSizeUsd !== null && Number.isFinite(maxSafeSizeUsd) && (
        <p className="mt-4 text-sm text-[var(--muted)]">
          Largest exit that stays within your limit:{' '}
          <span className="mono text-[var(--text)]">{usd(maxSafeSizeUsd)}</span>
          {result.exitCostUsd !== null && (
            <>
              {' '}
              · Estimated cost at this size:{' '}
              <span className="mono text-[var(--text)]">{usd(result.exitCostUsd)}</span>
            </>
          )}
        </p>
      )}

      {verdict !== 'CLEAR' && maxSafeSizeUsd !== null && onResize && maxSafeSizeUsd < sizeUsd && (
        <button
          type="button"
          onClick={() => onResize(Math.max(1, Math.floor(maxSafeSizeUsd)))}
          className="mt-4 min-h-11 rounded-[var(--radius-s)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-fg)]"
        >
          Resize to {usd(maxSafeSizeUsd)}
        </button>
      )}

      {result.problems.length > 0 && (
        <ul className="mt-4 space-y-1 text-xs text-[var(--muted)]">
          {result.problems.map((problem) => (
            <li key={problem}>· {problem}</li>
          ))}
        </ul>
      )}
    </section>
  );
}
