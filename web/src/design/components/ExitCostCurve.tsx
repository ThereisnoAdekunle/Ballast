import { useState } from 'react';
import type { CurvePoint, ExitLimitPct, StressCase } from '../types/ui';

interface ExitCostCurveProps {
  points: CurvePoint[];
  selectedSizeUsd: number;
  limitPct: ExitLimitPct;
  activeStress: StressCase | 'all';
  onStressChange: (s: StressCase | 'all') => void;
  selectedBasePct?: number | null;
  selectedDrop30Pct?: number | null;
  selectedDrop50Pct?: number | null;
}

function interpolatePct(
  points: CurvePoint[],
  sizeUsd: number,
  key: 'baseImpactPct' | 'drop30ImpactPct' | 'drop50ImpactPct',
): number | null {
  const valid = points.filter((p) => p[key] !== null);
  if (valid.length === 0) return null;
  if (sizeUsd <= valid[0]!.sizeUsd) {
    // interpolate from (0, 0) to first point
    const first = valid[0]!;
    const ratio = first.sizeUsd > 0 ? Math.max(0, sizeUsd / first.sizeUsd) : 0;
    return (first[key] ?? 0) * ratio;
  }
  for (let i = 1; i < valid.length; i++) {
    if (sizeUsd <= valid[i]!.sizeUsd) {
      const p0 = valid[i - 1]!;
      const p1 = valid[i]!;
      const t = (sizeUsd - p0.sizeUsd) / (p1.sizeUsd - p0.sizeUsd);
      return (p0[key] ?? 0) + t * ((p1[key] ?? 0) - (p0[key] ?? 0));
    }
  }
  return valid[valid.length - 1]![key];
}

export function ExitCostCurve({
  points,
  selectedSizeUsd,
  limitPct,
  activeStress,
  onStressChange,
  selectedBasePct,
  selectedDrop30Pct,
  selectedDrop50Pct,
}: ExitCostCurveProps) {
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const W = 720;
  const H = 310;
  const PAD = { top: 20, right: 24, bottom: 36, left: 52 };
  const plotW = W - PAD.left - PAD.right;
  const plotH = H - PAD.top - PAD.bottom;

  if (points.length === 0) {
    return (
      <div className="p-6 bg-surface border border-border rounded-lg flex flex-col gap-2 justify-center min-h-[340px]">
        <h2 className="text-base font-semibold text-text">Exit-cost curve</h2>
        <p className="text-sm text-muted">
          Unavailable — pool liquidity data is missing or zero for this token.
        </p>
      </div>
    );
  }

  const maxSize = Math.max(...points.map((p) => p.sizeUsd), selectedSizeUsd, 1000);
  const allPcts = points.flatMap((p) =>
    [p.baseImpactPct, p.drop30ImpactPct, p.drop50ImpactPct].filter(
      (v): v is number => v !== null,
    ),
  );
  const maxY = Math.min(100, Math.max(limitPct * 2.5, ...allPcts, 15));

  const xFor = (usd: number) => PAD.left + (Math.min(usd, maxSize) / maxSize) * plotW;
  const yFor = (pct: number) => PAD.top + plotH - (Math.min(pct, maxY) / maxY) * plotH;

  const buildPath = (key: 'baseImpactPct' | 'drop30ImpactPct' | 'drop50ImpactPct') => {
    const valid = points.filter((p) => p[key] !== null);
    if (valid.length === 0) return '';
    const origin = `M ${xFor(0).toFixed(1)} ${yFor(0).toFixed(1)}`;
    const segs = valid
      .map((p) => `L ${xFor(p.sizeUsd).toFixed(1)} ${yFor(p[key]!).toFixed(1)}`)
      .join(' ');
    return `${origin} ${segs}`;
  };

  const buildBaseAreaPath = () => {
    const valid = points.filter((p) => p.baseImpactPct !== null);
    if (valid.length === 0) return '';
    const line = buildPath('baseImpactPct');
    const last = valid[valid.length - 1]!;
    const lastX = xFor(last.sizeUsd).toFixed(1);
    const baseY = yFor(0).toFixed(1);
    return `${line} L ${lastX} ${baseY} L ${xFor(0).toFixed(1)} ${baseY} Z`;
  };

  const showBase = activeStress === 'all' || activeStress === 'base';
  const show30 = activeStress === 'all' || activeStress === 'drop30';
  const show50 = activeStress === 'all' || activeStress === 'drop50';

  const hovered = hoverIdx !== null ? points[hoverIdx] : null;
  const activeSize = hovered ? hovered.sizeUsd : selectedSizeUsd;
  const activeBase =
    hovered
      ? hovered.baseImpactPct
      : (selectedBasePct ?? interpolatePct(points, selectedSizeUsd, 'baseImpactPct'));
  const active30 =
    hovered
      ? hovered.drop30ImpactPct
      : (selectedDrop30Pct ?? interpolatePct(points, selectedSizeUsd, 'drop30ImpactPct'));
  const active50 =
    hovered
      ? hovered.drop50ImpactPct
      : (selectedDrop50Pct ?? interpolatePct(points, selectedSizeUsd, 'drop50ImpactPct'));

  const limitY = yFor(limitPct);
  const markerX = xFor(activeSize);

  return (
    <div className="p-5 sm:p-6 bg-surface border border-border rounded-lg flex flex-col gap-4 h-full">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <h2 className="text-base font-semibold text-text">Exit-cost curve</h2>
            <span className="px-1.5 py-0.5 text-[11px] font-mono-num rounded border border-border bg-bg text-muted">
              Estimate
            </span>
          </div>
          <p className="text-xs text-muted mt-0.5">
            Estimated exit slippage (%) by USD size across current and stressed pool depth
          </p>
        </div>

        <div
          className="inline-flex items-center gap-1 p-1 bg-bg border border-border rounded-lg"
          role="group"
          aria-label="Liquidity stress scenario filter"
        >
          {(
            [
              ['all', 'All'],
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
                className={`px-2.5 py-1 text-xs rounded-md interactive-transition ${
                  active
                    ? 'bg-accent-tint text-accent border border-accent-border font-medium'
                    : 'text-muted hover:text-text border border-transparent'
                }`}
              >
                {label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Live readout bar for selected or hovered size */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 p-3 bg-bg border border-border rounded-md text-xs font-mono-num">
        <div>
          <span className="text-text-quiet block">{hovered ? 'Hovered size' : 'Selected size'}</span>
          <span className="text-sm font-semibold text-accent">
            ${Math.round(activeSize).toLocaleString()}
          </span>
        </div>
        <div>
          <span className="text-text-quiet block">Current depth</span>
          <span className="text-sm font-semibold text-text">
            {activeBase !== null ? `${activeBase.toFixed(2)}%` : 'Unavailable'}
            {activeBase !== null && (
              <span className="text-muted font-normal ml-1">
                (${Math.round((activeSize * activeBase) / 100).toLocaleString()})
              </span>
            )}
          </span>
        </div>
        <div>
          <span className="text-text-quiet block">-30% liquidity</span>
          <span className="text-sm font-semibold text-warn">
            {active30 !== null ? `${active30.toFixed(2)}%` : 'Unavailable'}
          </span>
        </div>
        <div>
          <span className="text-text-quiet block">-50% liquidity</span>
          <span className="text-sm font-semibold text-block">
            {active50 !== null ? `${active50.toFixed(2)}%` : 'Unavailable'}
          </span>
        </div>
      </div>

      <div className="relative w-full overflow-x-auto">
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="w-full h-auto block select-none min-w-[380px]"
          role="img"
          aria-label="Exit cost percentage by USD position size"
        >
          <defs>
            <linearGradient id="tg-base-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stopColor="var(--text)" stopOpacity="0.12" />
              <stop offset="100%" stopColor="var(--text)" stopOpacity="0.0" />
            </linearGradient>
          </defs>

          {/* Y grid & ticks */}
          {[0, 0.25, 0.5, 0.75, 1].map((t) => {
            const pct = t * maxY;
            const y = yFor(pct);
            return (
              <g key={t}>
                <line
                  x1={PAD.left}
                  y1={y}
                  x2={W - PAD.right}
                  y2={y}
                  stroke="var(--border)"
                  strokeWidth="1"
                />
                <text
                  x={PAD.left - 10}
                  y={y + 4}
                  textAnchor="end"
                  fill="var(--text-quiet)"
                  fontSize="11"
                  fontFamily="var(--font-mono)"
                >
                  {pct.toFixed(0)}%
                </text>
              </g>
            );
          })}

          {/* Limit reference line (cyan interactive threshold) */}
          <line
            x1={PAD.left}
            y1={limitY}
            x2={W - PAD.right}
            y2={limitY}
            stroke="var(--accent)"
            strokeOpacity="0.65"
            strokeWidth="1.25"
            strokeDasharray="5 4"
          />
          <rect
            x={W - PAD.right - 76}
            y={Math.max(PAD.top, limitY - 19)}
            width="76"
            height="16"
            rx="3"
            fill="var(--surface-elevated)"
            stroke="var(--accent-border)"
            strokeWidth="1"
          />
          <text
            x={W - PAD.right - 38}
            y={Math.max(PAD.top + 11, limitY - 8)}
            textAnchor="middle"
            fill="var(--accent)"
            fontSize="10"
            fontFamily="var(--font-mono)"
          >
            Limit {limitPct}%
          </text>

          {/* Area under Current curve */}
          {showBase && <path d={buildBaseAreaPath()} fill="url(#tg-base-fill)" />}

          {/* Curves */}
          {show50 && (
            <path
              d={buildPath('drop50ImpactPct')}
              fill="none"
              stroke="var(--block)"
              strokeWidth="2"
              strokeLinecap="round"
            />
          )}
          {show30 && (
            <path
              d={buildPath('drop30ImpactPct')}
              fill="none"
              stroke="var(--warn)"
              strokeWidth="1.75"
              strokeDasharray="6 4"
              strokeLinecap="round"
            />
          )}
          {showBase && (
            <path
              d={buildPath('baseImpactPct')}
              fill="none"
              stroke="var(--text)"
              strokeWidth="2.5"
              strokeLinecap="round"
            />
          )}

          {/* Active position vertical marker & dots */}
          <line
            x1={markerX}
            y1={PAD.top}
            x2={markerX}
            y2={H - PAD.bottom}
            stroke="var(--accent)"
            strokeOpacity="0.6"
            strokeWidth="1.5"
          />
          {show50 && active50 !== null && (
            <circle cx={markerX} cy={yFor(active50)} r="4" fill="var(--block)" stroke="var(--bg)" strokeWidth="1.5" />
          )}
          {show30 && active30 !== null && (
            <circle cx={markerX} cy={yFor(active30)} r="4" fill="var(--warn)" stroke="var(--bg)" strokeWidth="1.5" />
          )}
          {showBase && activeBase !== null && (
            <circle cx={markerX} cy={yFor(activeBase)} r="4.5" fill="var(--text)" stroke="var(--bg)" strokeWidth="1.5" />
          )}

          {/* X-axis ticks */}
          {points
            .filter(
              (_, i) =>
                i % Math.max(1, Math.floor(points.length / 5)) === 0 || i === points.length - 1,
            )
            .map((p) => (
              <text
                key={p.sizeUsd}
                x={xFor(p.sizeUsd)}
                y={H - 10}
                textAnchor="middle"
                fill="var(--text-quiet)"
                fontSize="11"
                fontFamily="var(--font-mono)"
              >
                {`${p.sizeUsd >= 1000 ? `${(p.sizeUsd / 1000).toFixed(1)}k` : p.sizeUsd}`}
              </text>
            ))}

          {/* Interactive hover scrub slices */}
          {points.map((p, idx) => {
            const x = xFor(p.sizeUsd);
            const sliceW = plotW / points.length;
            return (
              <rect
                key={p.sizeUsd}
                x={Math.max(PAD.left, x - sliceW / 2)}
                y={PAD.top}
                width={sliceW}
                height={plotH}
                fill="transparent"
                className="cursor-crosshair"
                onMouseEnter={() => setHoverIdx(idx)}
                onMouseLeave={() => setHoverIdx(null)}
              />
            );
          })}
        </svg>
      </div>

      {/* Legend */}
      <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-border text-xs font-mono-num text-muted">
        <div className="flex flex-wrap items-center gap-4">
          <span className="inline-flex items-center gap-2 text-text">
            <span className="w-4 h-0.5 bg-text inline-block" /> Current liquidity
          </span>
          <span className="inline-flex items-center gap-2 text-warn">
            <span className="w-4 h-0 border-t-2 border-dashed border-warn inline-block" /> -30% stress
          </span>
          <span className="inline-flex items-center gap-2 text-block">
            <span className="w-4 h-0.5 bg-block inline-block" /> -50% stress
          </span>
          <span className="inline-flex items-center gap-2 text-accent">
            <span className="w-4 h-0 border-t border-dashed border-accent inline-block" /> {limitPct}% limit
          </span>
        </div>
        <span className="text-text-quiet">Hover curve to inspect any size</span>
      </div>
    </div>
  );
}
