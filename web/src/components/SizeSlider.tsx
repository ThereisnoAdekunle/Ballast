import { usd } from '../lib/format';

function niceCeil(value: number): number {
  const magnitude = 10 ** Math.floor(Math.log10(value));
  return Math.ceil(value / magnitude) * magnitude;
}

/**
 * Exact entry plus a slider that covers a useful range around the measured pool depth. The
 * slider alone cannot express every size, so the number field is the source of truth.
 */
export function SizeSlider({
  value,
  liquidityUsd,
  onChange,
  disabled = false,
}: {
  value: number;
  liquidityUsd: number | null;
  onChange: (sizeUsd: number) => void;
  disabled?: boolean;
}) {
  const max = liquidityUsd && liquidityUsd > 0 ? niceCeil(liquidityUsd * 0.4) : 100_000;
  const step = Math.max(1, Math.round(max / 200));
  const clamped = Math.min(Math.max(value, 1), max);

  return (
    <div>
      <div className="flex items-baseline justify-between gap-2">
        <label htmlFor="size-usd" className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
          Position size
        </label>
        <span className="text-xs text-[var(--muted)]">
          slider range {usd(max)}
          {liquidityUsd ? ' · 40% of pool depth' : ''}
        </span>
      </div>
      <div className="mono mt-1 text-[32px] font-medium leading-tight">{usd(value)}</div>
      <input
        id="size-usd"
        type="range"
        min={step}
        max={max}
        step={step}
        value={clamped}
        disabled={disabled}
        onChange={(event) => onChange(Number(event.target.value))}
        aria-valuetext={usd(clamped)}
        className="mt-2 min-h-11 w-full accent-[var(--accent)]"
      />
      <div className="mt-2 flex items-center gap-2">
        <span className="text-sm text-[var(--muted)]">$</span>
        <input
          type="number"
          min={1}
          step={1}
          value={value}
          disabled={disabled}
          onChange={(event) => {
            const next = Number(event.target.value);
            if (Number.isFinite(next) && next > 0) onChange(next);
          }}
          aria-label="Exact position size in US dollars"
          className="mono min-h-11 w-36 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--bg)] px-3 text-sm"
        />
      </div>
    </div>
  );
}
