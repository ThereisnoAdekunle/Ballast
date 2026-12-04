# UI_CODE.md — Tailguard Starter UI & Component Reference

Copy-ready CSS tokens, Tailwind mapping, and React + TypeScript components matching `DESIGN.md` and `ROADMAP.md` (Phases 2–4). Drop into `web/src/` and wire directly to `core/` and `data/`.

> **Note for Claude Code:** Keep `core/` pure TypeScript. These UI components accept plain typed view-models (including `source`, `timestampIso`, and `null` for unavailable metrics) so both live API data and `data/samples/` demo fixtures render identically.

---

## 1. Tokens & Base CSS (`web/src/styles/tokens.css`)

```css
:root {
  /* Strictly 5 color tokens */
  --bg: #0b0e11;
  --surface: #12171d;
  --text: #e6edf3;
  --muted: #8b96a3;
  --accent: #38bdf8;

  /* Derived tokens (no extra color tokens, no gradients) */
  --border: color-mix(in srgb, var(--text) 10%, transparent);
  --surface-hover: color-mix(in srgb, var(--text) 4%, var(--surface));
  --text-quiet: color-mix(in srgb, var(--muted) 78%, var(--bg));
  --accent-tint: color-mix(in srgb, var(--accent) 10%, var(--surface));
  --accent-border: color-mix(in srgb, var(--accent) 45%, transparent);

  /* Typography */
  --font-sans: 'Inter', system-ui, -apple-system, sans-serif;
  --font-mono: 'JetBrains Mono', ui-monospace, SFMono-Regular, monospace;
}

* {
  box-sizing: border-box;
}

html,
body {
  margin: 0;
  padding: 0;
  background-color: var(--bg);
  color: var(--text);
  font-family: var(--font-sans);
  font-size: 14px;
  font-weight: 400;
  line-height: 1.4;
  -webkit-font-smoothing: antialiased;
}

.tabular-nums {
  font-variant-numeric: tabular-nums;
}

.font-mono-num {
  font-family: var(--font-mono);
  font-variant-numeric: tabular-nums;
}

/* Type scale (only 12, 14, 16, 20, 24, 32, 48; weights 400 and 500 only) */
.t-48 { font-size: 48px; line-height: 1.1; letter-spacing: -0.025em; font-weight: 500; }
.t-32 { font-size: 32px; line-height: 1.1; letter-spacing: -0.025em; font-weight: 500; }
.t-24 { font-size: 24px; line-height: 1.1; letter-spacing: -0.015em; font-weight: 500; }
.t-20 { font-size: 20px; line-height: 1.4; letter-spacing: -0.015em; font-weight: 500; }
.t-16 { font-size: 16px; line-height: 1.4; font-weight: 500; }
.t-14 { font-size: 14px; line-height: 1.4; font-weight: 400; }
.t-12 { font-size: 12px; line-height: 1.4; font-weight: 400; }

:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: 2px;
}

.interactive-transition {
  transition: background-color 150ms cubic-bezier(0.2, 0, 0, 1),
              border-color 150ms cubic-bezier(0.2, 0, 0, 1),
              color 150ms cubic-bezier(0.2, 0, 0, 1);
}

@media (prefers-reduced-motion: reduce) {
  .interactive-transition {
    transition: none;
  }
}
```

---

## 2. Tailwind Config Constraints (`web/tailwind.config.ts`)

Lock Tailwind to the exact spacing (`4–64`), type (`12–48`), weight (`400`, `500`), and color tokens so arbitrary values cannot drift.

```ts
import type { Config } from 'tailwindcss';

export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    colors: {
      transparent: 'transparent',
      bg: 'var(--bg)',
      surface: 'var(--surface)',
      'surface-hover': 'var(--surface-hover)',
      text: 'var(--text)',
      muted: 'var(--muted)',
      'text-quiet': 'var(--text-quiet)',
      accent: 'var(--accent)',
      'accent-tint': 'var(--accent-tint)',
      border: 'var(--border)',
      'accent-border': 'var(--accent-border)',
    },
    spacing: {
      '0': '0px',
      '4': '4px',
      '8': '8px',
      '12': '12px',
      '16': '16px',
      '24': '24px',
      '32': '32px',
      '48': '48px',
      '64': '64px',
    },
    fontSize: {
      '12': ['12px', { lineHeight: '1.4' }],
      '14': ['14px', { lineHeight: '1.4' }],
      '16': ['16px', { lineHeight: '1.4' }],
      '20': ['20px', { lineHeight: '1.4', letterSpacing: '-0.015em' }],
      '24': ['24px', { lineHeight: '1.1', letterSpacing: '-0.015em' }],
      '32': ['32px', { lineHeight: '1.1', letterSpacing: '-0.025em' }],
      '48': ['48px', { lineHeight: '1.1', letterSpacing: '-0.025em' }],
    },
    fontWeight: {
      normal: '400',
      medium: '500',
    },
    extend: {
      fontFamily: {
        sans: ['var(--font-sans)'],
        mono: ['var(--font-mono)'],
      },
      boxShadow: {
        none: 'none',
      },
    },
  },
  plugins: [],
} satisfies Config;
```

---

## 3. Shared UI Types (`web/src/types/ui.ts`)

```ts
export type DataSource = 'CoinGecko' | 'Solana RPC' | 'Jupiter' | 'Model';
export type Verdict = 'CLEAR' | 'WARN' | 'BLOCK';
export type ExitLimitPct = 2 | 5 | 10;
export type StressCase = 'base' | 'drop30' | 'drop50';

export interface AttributedValue<T = string> {
  value: T | null; // null renders strictly as "Unavailable"
  source: DataSource;
  timestampIso: string | null;
  isEstimate?: boolean;
  detail?: string; // shown inside tooltip or disclosure toggle
}

export interface CurvePoint {
  sizeUsd: number;
  baseImpactPct: number | null;
  drop30ImpactPct: number | null;
  drop50ImpactPct: number | null;
}

export interface TokenSignal {
  id: string;
  label: string;
  metric: AttributedValue<string>;
  status: 'ok' | 'caution' | 'unavailable';
}

export interface WalletHoldingRow {
  mint: string;
  symbol: string;
  balanceUsd: AttributedValue<number>;
  exitCostPct: AttributedValue<number>;
  maxSafeSizeUsd: AttributedValue<number>;
  stress50Pct: AttributedValue<number>;
  verdict: Verdict | null;
}
```

---

## 4. Core Primitives

### `web/src/components/ProvenanceMeta.tsx`
```tsx
import type { DataSource } from '../types/ui';

interface ProvenanceMetaProps {
  source: DataSource;
  timestampIso: string | null;
  isEstimate?: boolean;
}

function formatUtcTime(iso: string | null): string {
  if (!iso) return 'No timestamp';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'No timestamp';
  return `${d.toISOString().slice(11, 19)} UTC`;
}

export function ProvenanceMeta({ source, timestampIso, isEstimate }: ProvenanceMetaProps) {
  return (
    <span className="inline-flex items-center gap-8 text-12 text-text-quiet font-mono-num">
      <span>{source}</span>
      <span aria-hidden="true">·</span>
      <time dateTime={timestampIso ?? undefined} title={timestampIso ?? 'Timestamp unavailable'}>
        {formatUtcTime(timestampIso)}
      </time>
      {isEstimate && (
        <span className="px-4 border border-border rounded-[2px] text-muted">
          Estimate
        </span>
      )}
    </span>
  );
}
```

### `web/src/components/VerdictBadge.tsx`
```tsx
import type { Verdict } from '../types/ui';

interface VerdictBadgeProps {
  verdict: Verdict | null;
}

export function VerdictBadge({ verdict }: VerdictBadgeProps) {
  if (!verdict) {
    return (
      <span className="inline-flex items-center gap-8 px-12 py-4 text-12 font-medium border border-border text-muted rounded-[4px]">
        <span aria-hidden="true">○</span>
        UNAVAILABLE
      </span>
    );
  }

  const styles: Record<Verdict, { box: string; glyph: string }> = {
    CLEAR: {
      box: 'border border-border bg-surface text-text',
      glyph: '✓',
    },
    WARN: {
      box: 'border border-accent-border bg-accent-tint text-accent',
      glyph: '▲',
    },
    BLOCK: {
      box: 'border-2 border-accent bg-accent-tint text-accent',
      glyph: '■',
    },
  };

  const current = styles[verdict];

  return (
    <span
      className={`inline-flex items-center gap-8 px-12 py-4 text-12 font-medium tracking-[0.04em] rounded-[4px] ${current.box}`}
    >
      <span aria-hidden="true">{current.glyph}</span>
      {verdict}
    </span>
  );
}
```

### `web/src/components/StatValue.tsx`
```tsx
import type { AttributedValue } from '../types/ui';
import { ProvenanceMeta } from './ProvenanceMeta';

interface StatValueProps {
  label: string;
  metric: AttributedValue<string>;
  size?: 'hero' | 'card';
}

export function StatValue({ label, metric, size = 'card' }: StatValueProps) {
  const isMissing = metric.value === null;
  const valueClass = size === 'hero' ? 't-48' : 't-24';

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center justify-between gap-8">
        <span className="text-12 text-muted">{label}</span>
        {metric.detail && (
          <details className="text-12 text-muted">
            <summary className="cursor-pointer select-none hover:text-text interactive-transition">
              Detail
            </summary>
            <p className="mt-4 text-12 text-muted">{metric.detail}</p>
          </details>
        )}
      </div>

      <div className={`${valueClass} font-mono-num ${isMissing ? 'text-muted' : 'text-text'}`}>
        {isMissing ? 'Unavailable' : metric.value}
      </div>

      <ProvenanceMeta
        source={metric.source}
        timestampIso={metric.timestampIso}
        isEstimate={metric.isEstimate}
      />
    </div>
  );
}
```

---

## 5. Exit-Cost Curve Diagram (`web/src/components/ExitCostCurve.tsx`)

Custom SVG diagram with zero external chart library overhead, strict 5-token palette, hover inspection, selected position marker, and limit line.

```tsx
import { useState } from 'react';
import type { CurvePoint, ExitLimitPct, StressCase } from '../types/ui';

interface ExitCostCurveProps {
  points: CurvePoint[];
  selectedSizeUsd: number;
  limitPct: ExitLimitPct;
  activeStress: StressCase | 'all';
  onStressChange: (s: StressCase | 'all') => void;
}

export function ExitCostCurve({
  points,
  selectedSizeUsd,
  limitPct,
  activeStress,
  onStressChange,
}: ExitCostCurveProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 640;
  const H = 260;
  const PAD = { top: 16, right: 24, bottom: 32, left: 48 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  if (points.length === 0) {
    return (
      <div className="p-24 bg-surface border border-border rounded-[4px] text-14 text-muted">
        Exit-cost curve unavailable for this token.
      </div>
    );
  }

  const maxSize = Math.max(...points.map((p) => p.sizeUsd), selectedSizeUsd, 1000);
  const allPcts = points.flatMap((p) =>
    [p.baseImpactPct, p.drop30ImpactPct, p.drop50ImpactPct].filter(
      (v): v is number => v !== null
    )
  );
  const maxY = Math.max(limitPct * 2.5, ...allPcts, 15);

  const xFor = (usd: number) => PAD.left + (usd / maxSize) * plotW;
  const yFor = (pct: number) => PAD.top + plotH - (Math.min(pct, maxY) / maxY) * plotH;

  const buildPath = (key: 'baseImpactPct' | 'drop30ImpactPct' | 'drop50ImpactPct') => {
    const valid = points.filter((p) => p[key] !== null);
    if (valid.length === 0) return '';
    return valid
      .map((p, i) => `${i === 0 ? 'M' : 'L'} ${xFor(p.sizeUsd).toFixed(1)} ${yFor(p[key]!).toFixed(1)}`)
      .join(' ');
  };

  const showBase = activeStress === 'all' || activeStress === 'base';
  const show30 = activeStress === 'all' || activeStress === 'drop30';
  const show50 = activeStress === 'all' || activeStress === 'drop50';

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;
  const limitY = yFor(limitPct);
  const markerX = xFor(selectedSizeUsd);

  return (
    <div className="p-24 bg-surface border border-border rounded-[4px] flex flex-col gap-16">
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div>
          <h2 className="text-16 text-text font-medium">Exit-cost curve</h2>
          <p className="text-12 text-muted">Estimated slippage vs position size across liquidity scenarios</p>
        </div>

        <div className="flex items-center gap-4" role="group" aria-label="Liquidity stress scenario filter">
          {(
            [
              ['all', 'All curves'],
              ['base', 'Current'],
              ['drop30', '-30% liq'],
              ['drop50', '-50% liq'],
            ] as const
          ).map(([id, label]) => {
            const active = activeStress === id;
            return (
              <button
                key={id}
                type="button"
                onClick={() => onStressChange(id)}
                className={`px-8 py-4 text-12 rounded-[4px] border interactive-transition ${
                  active
                    ? 'border-accent-border bg-accent-tint text-accent font-medium'
                    : 'border-border bg-surface text-muted hover:text-text'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none"
          role="img"
          aria-label="Exit cost percentage by USD position size"
        >
          {/* Horizontal grid & Y labels */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const pct = t * maxY;
            const y = yFor(pct);
            return (
              <g key={t}>
                <line x1={PAD.left} y1={y} x2={W - PAD.right} y2={y} stroke="var(--border)" strokeWidth="1" />
                <text
                  x={PAD.left - 8}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--muted)"
                  fontSize="12"
                  fontFamily="var(--font-mono)"
                >
                  {pct.toFixed(0)}%
                </text>
              </g>
            );
          })}

          {/* Limit threshold line */}
          <line
            x1={PAD.left}
            y1={limitY}
            x2={W - PAD.right}
            y2={limitY}
            stroke="var(--muted)"
            strokeWidth="1"
            strokeDasharray="4 4"
          />
          <text
            x={W - PAD.right}
            y={limitY - 6}
            textAnchor="end"
            fill="var(--muted)"
            fontSize="12"
            fontFamily="var(--font-mono)"
          >
            Limit {limitPct}%
          </text>

          {/* Selected position size line */}
          <line
            x1={markerX}
            y1={PAD.top}
            x2={markerX}
            y2={H - PAD.bottom}
            stroke="var(--accent-border)"
            strokeWidth="1"
          />

          {/* Curves */}
          {showBase && (
            <path d={buildPath('baseImpactPct')} fill="none" stroke="var(--text)" strokeWidth="2" />
          )}
          {show30 && (
            <path
              d={buildPath('drop30ImpactPct')}
              fill="none"
              stroke="var(--muted)"
              strokeWidth="1.5"
              strokeDasharray="6 4"
            />
          )}
          {show50 && (
            <path d={buildPath('drop50ImpactPct')} fill="none" stroke="var(--accent)" strokeWidth="2" />
          )}

          {/* X-axis ticks */}
          {points
            .filter((_, i) => i % Math.max(1, Math.floor(points.length / 4)) === 0 || i === points.length - 1)
            .map((p) => (
              <text
                key={p.sizeUsd}
                x={xFor(p.sizeUsd)}
                y={H - 8}
                textAnchor="middle"
                fill="var(--muted)"
                fontSize="12"
                fontFamily="var(--font-mono)"
              >
                ${p.sizeUsd >= 1000 ? `${(p.sizeUsd / 1000).toFixed(1)}k` : p.sizeUsd}
              </text>
            ))}

          {/* Hover hit targets */}
          {points.map((p, idx) => {
            const x = xFor(p.sizeUsd);
            const sliceW = plotW / points.length;
            return (
              <rect
                key={p.sizeUsd}
                x={x - sliceW / 2}
                y={PAD.top}
                width={sliceW}
                height={plotH}
                fill="transparent"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>
      </div>

      {/* Legend + Hover Readout */}
      <div className="flex flex-wrap items-center justify-between gap-12 pt-8 border-t border-border text-12 font-mono-num">
        <div className="flex flex-wrap items-center gap-16 text-muted">
          <span className="inline-flex items-center gap-8 text-text">
            <span className="w-16 h-[2px] bg-text inline-block" /> Current
          </span>
          <span className="inline-flex items-center gap-8">
            <span className="w-16 h-0 border-t border-dashed border-muted inline-block" /> -30% liquidity
          </span>
          <span className="inline-flex items-center gap-8 text-accent">
            <span className="w-16 h-[2px] bg-accent inline-block" /> -50% liquidity
          </span>
        </div>

        <div className="text-muted">
          {hovered ? (
            <span>
              Size ${hovered.sizeUsd.toLocaleString()} · Base{' '}
              {hovered.baseImpactPct !== null ? `${hovered.baseImpactPct.toFixed(2)}%` : 'Unavailable'} · -50%{' '}
              {hovered.drop50ImpactPct !== null ? `${hovered.drop50ImpactPct.toFixed(2)}%` : 'Unavailable'}
            </span>
          ) : (
            <span>Selected size: ${selectedSizeUsd.toLocaleString()}</span>
          )}
        </div>
      </div>
    </div>
  );
}
```

---

## 6. Swap Guard (`web/src/components/SwapGuard.tsx`)

Implements Phase 2 execution guard rules: `BLOCK` disables signing (only offers `Resize to max safe size`), `WARN` requires explicit acknowledgment, `CLEAR` enables signing. Never auto-signs.

```tsx
import { useState } from 'react';
import type { AttributedValue, ExitLimitPct, Verdict } from '../types/ui';
import { VerdictBadge } from './VerdictBadge';
import { ProvenanceMeta } from './ProvenanceMeta';

interface SwapGuardProps {
  symbol: string;
  sizeUsd: number;
  maxSafeSizeUsd: number | null;
  limitPct: ExitLimitPct;
  verdict: Verdict | null;
  jupiterImpactPct: AttributedValue<number>;
  modelVsQuoteMismatch: boolean;
  walletConnected: boolean;
  onResizeToSafe: (safeUsd: number) => void;
  onRequestSign: () => void;
  onConnectWallet: () => void;
}

export function SwapGuard({
  symbol,
  sizeUsd,
  maxSafeSizeUsd,
  limitPct,
  verdict,
  jupiterImpactPct,
  modelVsQuoteMismatch,
  walletConnected,
  onResizeToSafe,
  onRequestSign,
  onConnectWallet,
}: SwapGuardProps) {
  const [warnConfirmed, setWarnConfirmed] = useState(false);

  const canSign =
    walletConnected &&
    verdict !== null &&
    verdict !== 'BLOCK' &&
    (verdict === 'CLEAR' || (verdict === 'WARN' && warnConfirmed));

  return (
    <section
      aria-label="Swap execution guard"
      className={`p-24 bg-surface rounded-[4px] flex flex-col gap-16 ${
        verdict === 'BLOCK' ? 'border-2 border-accent' : 'border border-border'
      }`}
    >
      <div className="flex flex-wrap items-center justify-between gap-12">
        <div className="flex items-center gap-12">
          <VerdictBadge verdict={verdict} />
          <h2 className="text-16 font-medium text-text">
            Swap guard · Sell ${sizeUsd.toLocaleString()} {symbol}
          </h2>
        </div>

        <div className="flex flex-col items-end gap-4">
          <span className="text-14 font-mono-num text-text">
            Jupiter impact:{' '}
            {jupiterImpactPct.value !== null ? `${jupiterImpactPct.value.toFixed(2)}%` : 'Unavailable'}
          </span>
          <ProvenanceMeta
            source={jupiterImpactPct.source}
            timestampIso={jupiterImpactPct.timestampIso}
          />
        </div>
      </div>

      {modelVsQuoteMismatch && (
        <div className="p-12 bg-accent-tint border border-accent-border rounded-[4px] text-12 text-accent">
          Jupiter quote impact diverges from the liquidity model. Review route depth before signing.
        </div>
      )}

      {verdict === 'WARN' && (
        <label className="flex items-center gap-8 text-14 text-text cursor-pointer select-none">
          <input
            type="checkbox"
            checked={warnConfirmed}
            onChange={(e) => setWarnConfirmed(e.target.checked)}
            className="w-16 h-16 accent-[var(--accent)]"
          />
          <span>
            I accept estimated exit cost above my {limitPct}% limit and want to approve in wallet.
          </span>
        </label>
      )}

      {verdict === 'BLOCK' && (
        <p className="text-14 text-muted">
          Signing is disabled because estimated exit cost exceeds 2x your {limitPct}% limit.
          Resize within safe liquidity or inspect the exit-cost curve.
        </p>
      )}

      <div className="flex flex-wrap items-center gap-12">
        {!walletConnected ? (
          <button
            type="button"
            onClick={onConnectWallet}
            className="px-16 py-8 text-14 font-medium bg-accent-tint border border-accent-border text-accent rounded-[4px] interactive-transition hover:bg-surface-hover"
          >
            Connect wallet to swap
          </button>
        ) : (
          <>
            {(verdict === 'WARN' || verdict === 'BLOCK') && maxSafeSizeUsd !== null && (
              <button
                type="button"
                onClick={() => onResizeToSafe(maxSafeSizeUsd)}
                className="px-16 py-8 text-14 font-medium bg-accent-tint border border-accent-border text-accent rounded-[4px] interactive-transition hover:bg-surface-hover"
              >
                Resize to max safe size (${Math.floor(maxSafeSizeUsd).toLocaleString()})
              </button>
            )}

            <button
              type="button"
              disabled={!canSign}
              onClick={onRequestSign}
              className={`px-16 py-8 text-14 font-medium rounded-[4px] border interactive-transition ${
                canSign
                  ? 'border-border bg-surface text-text hover:bg-surface-hover'
                  : 'border-border bg-surface text-text-quiet cursor-not-allowed'
              }`}
            >
              {verdict === 'BLOCK' ? 'Signing disabled' : 'Review & sign in wallet'}
            </button>
          </>
        )}
      </div>
    </section>
  );
}
```

---

## 7. Wallet Holdings Table (`web/src/components/HoldingsTable.tsx`)

Implements Phase 4 `My Wallet -> Holdings` with `tabular-nums`, `Unavailable` fallbacks, and direct `Check` handoff at the user's holding size.

```tsx
import type { WalletHoldingRow } from '../types/ui';
import { VerdictBadge } from './VerdictBadge';

interface HoldingsTableProps {
  rows: WalletHoldingRow[];
  onCheckHolding: (mint: string, sizeUsd: number) => void;
}

function fmtUsd(val: number | null): string {
  if (val === null) return 'Unavailable';
  return `$${val.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function fmtPct(val: number | null): string {
  if (val === null) return 'Unavailable';
  return `${val.toFixed(2)}%`;
}

export function HoldingsTable({ rows, onCheckHolding }: HoldingsTableProps) {
  if (rows.length === 0) {
    return (
      <div className="p-24 bg-surface border border-border rounded-[4px] text-14 text-muted">
        No SPL token holdings found for this wallet.
      </div>
    );
  }

  return (
    <div className="bg-surface border border-border rounded-[4px] overflow-x-auto">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="border-b border-border text-12 text-muted">
            <th className="py-12 px-16 font-medium">Token</th>
            <th className="py-12 px-16 font-medium text-right">Value</th>
            <th className="py-12 px-16 font-medium text-right">Exit cost</th>
            <th className="py-12 px-16 font-medium text-right">Max safe size</th>
            <th className="py-12 px-16 font-medium text-right">-50% stress</th>
            <th className="py-12 px-16 font-medium">Verdict</th>
            <th className="py-12 px-16 font-medium text-right">Action</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.mint}
              className="border-b border-border last:border-b-0 hover:bg-surface-hover interactive-transition"
            >
              <td className="py-12 px-16">
                <div className="text-14 font-medium text-text">{row.symbol}</div>
                <div className="text-12 font-mono-num text-text-quiet">
                  {row.mint.slice(0, 4)}…{row.mint.slice(-4)}
                </div>
              </td>
              <td className="py-12 px-16 text-14 font-mono-num text-right text-text">
                {fmtUsd(row.balanceUsd.value)}
              </td>
              <td className="py-12 px-16 text-14 font-mono-num text-right text-text">
                {fmtPct(row.exitCostPct.value)}
              </td>
              <td className="py-12 px-16 text-14 font-mono-num text-right text-muted">
                {fmtUsd(row.maxSafeSizeUsd.value)}
              </td>
              <td className="py-12 px-16 text-14 font-mono-num text-right text-accent">
                {fmtPct(row.stress50Pct.value)}
              </td>
              <td className="py-12 px-16">
                <VerdictBadge verdict={row.verdict} />
              </td>
              <td className="py-12 px-16 text-right">
                <button
                  type="button"
                  onClick={() => onCheckHolding(row.mint, row.balanceUsd.value ?? 1000)}
                  className="px-12 py-4 text-12 font-medium border border-border rounded-[4px] text-text hover:bg-surface-hover interactive-transition"
                >
                  Check
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
```

---

## 8. How It Works Visual Diagram (`web/src/components/HowItWorksDiagram.tsx`)

Replaces prose explanations with a 3-stage architecture flow and expandable methodology toggle.

```tsx
export function HowItWorksDiagram() {
  const steps = [
    {
      step: '01',
      title: 'Read market and chain state',
      source: 'CoinGecko · Solana RPC',
      detail: 'Pool liquidity, 24h volume, pool age, mint/freeze authority, top-10 holder share.',
    },
    {
      step: '02',
      title: 'Model exit and stress cases',
      source: 'Pure TypeScript engine',
      detail: 'Estimates exit cost at your USD size under current, -30%, and -50% liquidity.',
    },
    {
      step: '03',
      title: 'Guard swap execution',
      source: 'Jupiter quote · Wallet',
      detail: 'Compares live quote impact to model; blocks >2x limit and requires explicit confirm on WARN.',
    },
  ];

  return (
    <div className="flex flex-col gap-24">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-16">
        {steps.map((s) => (
          <div key={s.step} className="p-24 bg-surface border border-border rounded-[4px] flex flex-col gap-8">
            <span className="text-12 font-mono-num text-accent">{s.step}</span>
            <h3 className="text-16 font-medium text-text">{s.title}</h3>
            <p className="text-14 text-muted">{s.detail}</p>
            <span className="text-12 font-mono-num text-text-quiet pt-8 border-t border-border">
              {s.source}
            </span>
          </div>
        ))}
      </div>

      <details className="p-16 bg-surface border border-border rounded-[4px]">
        <summary className="text-14 font-medium text-text cursor-pointer select-none">
          Verdict rules and missing-data policy
        </summary>
        <div className="mt-12 grid grid-cols-1 md:grid-cols-2 gap-16 text-14 text-muted">
          <div>
            CLEAR: estimated exit cost is within your selected limit (2%, 5%, or 10%).
            WARN: above limit up to 2x limit. BLOCK: above 2x limit or zero exit liquidity.
          </div>
          <div>
            Missing inputs from CoinGecko, Solana RPC, or Jupiter are never guessed and render
            as Unavailable. Non-custodial: every swap is approved in your wallet. Not financial advice.
          </div>
        </div>
      </details>
    </div>
  );
}
```

---

## 9. Phase 3 Design Gallery Route (`web/src/pages/DesignGallery.tsx`)

Add `/design` in Phase 3 so tokens, states, and components can be visually verified in isolation before wiring live wallet flows.

```tsx
import { VerdictBadge } from '../components/VerdictBadge';
import { StatValue } from '../components/StatValue';
import { ExitCostCurve } from '../components/ExitCostCurve';
import { SwapGuard } from '../components/SwapGuard';

const NOW = '2026-12-03T09:30:00.000Z';

const SAMPLE_CURVE = [
  { sizeUsd: 500, baseImpactPct: 0.9, drop30ImpactPct: 1.4, drop50ImpactPct: 2.1 },
  { sizeUsd: 1000, baseImpactPct: 1.8, drop30ImpactPct: 2.7, drop50ImpactPct: 4.1 },
  { sizeUsd: 2500, baseImpactPct: 4.3, drop30ImpactPct: 6.4, drop50ImpactPct: 9.8 },
  { sizeUsd: 5000, baseImpactPct: 8.4, drop30ImpactPct: 12.2, drop50ImpactPct: 18.5 },
  { sizeUsd: 10000, baseImpactPct: 16.1, drop30ImpactPct: 23.4, drop50ImpactPct: 34.0 },
];

export function DesignGallery() {
  return (
    <main className="max-w-[1120px] mx-auto px-24 py-48 flex flex-col gap-48">
      <header className="flex flex-col gap-8 border-b border-border pb-24">
        <span className="text-12 font-mono-num text-accent">/design · System specimen</span>
        <h1 className="t-32 text-text">Tailguard design tokens and states</h1>
      </header>

      <section className="flex flex-col gap-16">
        <h2 className="t-20 text-text">Verdict & metric states</h2>
        <div className="flex flex-wrap items-center gap-12">
          <VerdictBadge verdict="CLEAR" />
          <VerdictBadge verdict="WARN" />
          <VerdictBadge verdict="BLOCK" />
          <VerdictBadge verdict={null} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-16">
          <div className="p-24 bg-surface border border-border rounded-[4px]">
            <StatValue
              label="Estimated exit cost"
              size="hero"
              metric={{ value: '8.40%', source: 'Model', timestampIso: NOW, isEstimate: true }}
            />
          </div>
          <div className="p-24 bg-surface border border-border rounded-[4px]">
            <StatValue
              label="Pool liquidity"
              metric={{ value: '$42,180', source: 'CoinGecko', timestampIso: NOW }}
            />
          </div>
          <div className="p-24 bg-surface border border-border rounded-[4px]">
            <StatValue
              label="Top-10 holder share"
              metric={{ value: null, source: 'Solana RPC', timestampIso: NOW }}
            />
          </div>
        </div>
      </section>

      <ExitCostCurve
        points={SAMPLE_CURVE}
        selectedSizeUsd={5000}
        limitPct={5}
        activeStress="all"
        onStressChange={() => {}}
      />

      <SwapGuard
        symbol="SAMPLE"
        sizeUsd={5000}
        maxSafeSizeUsd={2800}
        limitPct={5}
        verdict="WARN"
        jupiterImpactPct={{ value: 8.62, source: 'Jupiter', timestampIso: NOW }}
        modelVsQuoteMismatch={false}
        walletConnected={true}
        onResizeToSafe={() => {}}
        onRequestSign={() => {}}
        onConnectWallet={() => {}}
      />
    </main>
  );
}
```
