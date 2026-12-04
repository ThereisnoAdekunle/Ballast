import type { GuardAction, GuardDecision } from '@core/guard';
import type { GuardQuote } from '../lib/api';
import { pct, usd, utcTime } from '../lib/format';
import { Badge, type BadgeTone } from './Badge';

const TONE: Record<GuardAction, BadgeTone> = {
  allow: 'ok',
  confirm: 'warn',
  block: 'block',
};

const LABEL: Record<GuardAction, string> = {
  allow: 'Allowed',
  confirm: 'Confirm required',
  block: 'Blocked',
};

const FRAME: Record<GuardAction, string> = {
  allow: 'border-[var(--ok)]',
  confirm: 'border-[var(--warn)]',
  block: 'border-[var(--block)]',
};

/**
 * The pre-signature decision. Shows what the guard would do with this exact swap: pass it, make
 * the user accept the cost, or refuse it and offer the largest size that fits.
 */
export function SwapGuard({
  guard,
  quote,
  confirmed,
  busy,
  onConfirm,
  onResize,
}: {
  guard: GuardDecision;
  quote: GuardQuote;
  confirmed: boolean;
  busy: boolean;
  onConfirm: () => void;
  onResize: (sizeUsd: number) => void;
}) {
  const suggestion = guard.suggestedSizeUsd;

  return (
    <section
      className={`rounded-[var(--radius-m)] border bg-[var(--surface)] p-6 ${FRAME[guard.action]}`}
      aria-labelledby="guard-headline"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 id="guard-headline" className="text-base font-medium">
            Swap guard
          </h2>
          <Badge tone={TONE[guard.action]}>{LABEL[guard.action]}</Badge>
        </div>
        {confirmed && guard.action === 'allow' && (
          <span className="text-xs text-[var(--muted)]">you confirmed this cost</span>
        )}
      </div>

      <p className="mt-2 max-w-prose text-sm">{guard.reason}</p>

      <dl className="mono mt-3 flex flex-wrap gap-x-6 gap-y-1 text-xs text-[var(--muted)]">
        <div className="flex gap-2">
          <dt>exit size</dt>
          <dd className="text-[var(--text)]">{usd(quote.sizeUsd)}</dd>
        </div>
        <div className="flex gap-2">
          <dt>quote</dt>
          <dd className="text-[var(--text)]">
            {quote.quoteCostPct === null ? 'unavailable' : pct(quote.quoteCostPct)}
          </dd>
        </div>
        <div className="flex gap-2">
          <dt>fetched</dt>
          <dd className="text-[var(--text)]">{utcTime(quote.fetchedAt)}</dd>
        </div>
      </dl>

      <p className="mt-2 text-xs text-[var(--muted)]">
        {quote.quoteCostPct === null
          ? (quote.note ??
            'No live Jupiter quote was requested, so this decision comes from the model alone.')
          : quote.note ?? 'Jupiter quote at the same size, routed to USDC.'}
      </p>

      {guard.mismatch && (
        <p className="mt-2 text-xs text-[var(--warn)]">
          The live quote and the model disagree, so the guard goes with the quote.
        </p>
      )}

      {busy && (
        <p className="mt-2 text-xs text-[var(--muted)]">Asking the guard again…</p>
      )}

      <div className="mt-4 flex flex-wrap gap-2">
        {guard.action === 'confirm' && (
          <button
            type="button"
            onClick={onConfirm}
            disabled={busy}
            className="min-h-11 rounded-[var(--radius-s)] bg-[var(--warn)] px-4 text-sm font-medium text-[var(--bg)] disabled:opacity-50"
          >
            I accept this cost
          </button>
        )}
        {guard.action === 'block' && suggestion !== null && (
          <button
            type="button"
            onClick={() => onResize(suggestion)}
            disabled={busy}
            className="min-h-11 rounded-[var(--radius-s)] border border-[var(--line)] px-4 text-sm font-medium disabled:opacity-50"
          >
            Resize to {usd(suggestion)}
          </button>
        )}
      </div>

      <p className="mt-3 text-xs text-[var(--muted)]">
        This is the decision a swap has to pass. If it allows, the Sign the swap panel builds the
        transaction with your wallet address, asks your wallet to sign it, and re-checks the guard
        on that exact transaction first. Tailguard never holds a key.
      </p>
    </section>
  );
}