import { useEffect, useRef } from 'react';
import { exitCostFraction, maxSafeSizeUsd as invertModel, type ModelParams } from '@core/exitModel';
import { pct, usd } from '../lib/format';

interface ExitCurveProps {
  params: ModelParams;
  liquidityUsd: number;
  sizeUsd: number;
  limitPct: number;
}

interface Series {
  key: string;
  label: string;
  liquidityUsd: number;
  color: string;
  dash: string | undefined;
}

const W = 640;
const H = 260;
const PAD = { top: 16, right: 16, bottom: 30, left: 52 };

const SAMPLES = 72;

/**
 * The exit-cost curve at the measured pool depth and under two liquidity shocks. Costs are
 * computed with the same fitted model the verdict uses, so the chart cannot disagree with the
 * number above it.
 */
export function ExitCurve({ params, liquidityUsd, sizeUsd, limitPct }: ExitCurveProps) {
 const svgRef = useRef<SVGSVGElement>(null);
 useEffect(() => {
   if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
   const svg = svgRef.current;
   if (!svg) return;
   const paths = svg.querySelectorAll<SVGPathElement>('path[data-draw]');
   paths.forEach((p) => {
     const len = p.getTotalLength();
     p.style.strokeDasharray = `${len}`;
     p.style.strokeDashoffset = `${len}`;
     requestAnimationFrame(() => {
       p.style.transition = 'stroke-dashoffset 640ms cubic-bezier(0.16, 1, 0.3, 1)';
       p.style.strokeDashoffset = '0';
     });
   });
 }, [liquidityUsd, params]);
  if (!Number.isFinite(liquidityUsd) || liquidityUsd <= 0) {
    return (
      <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
        <h2 className="text-base font-medium">Exit-cost curve</h2>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Unavailable: pool liquidity is missing, so the curve cannot be drawn.
        </p>
      </section>
    );
  }

  const safe = invertModel(params, liquidityUsd, limitPct);
  const maxX = Math.min(
    liquidityUsd * 0.9,
    Math.max(sizeUsd * 1.6, (safe ?? 0) * 1.25, 250),
  );
  const atSize = exitCostFraction(params, sizeUsd, liquidityUsd);
  const yMax = Math.min(100, Math.max(limitPct * 3, (atSize ?? 0) * 100 * 1.6, 1));

  const x = (value: number) =>
    PAD.left + (Math.min(value, maxX) / maxX) * (W - PAD.left - PAD.right);
  const y = (percent: number) =>
    PAD.top + (1 - Math.min(percent, yMax) / yMax) * (H - PAD.top - PAD.bottom);

  const series: Series[] = [
    { key: 'now', label: 'Pool depth now', liquidityUsd, color: 'var(--accent)', dash: undefined },
    {
      key: 'drop30',
      label: 'Liquidity −30%',
      liquidityUsd: liquidityUsd * 0.7,
      color: 'var(--warn)',
      dash: '6 4',
    },
    {
      key: 'drop50',
      label: 'Liquidity −50%',
      liquidityUsd: liquidityUsd * 0.5,
      color: 'var(--block)',
      dash: '2 3',
    },
  ];

  const paths = series.map((entry) => {
    const points: string[] = [];
    for (let index = 0; index <= SAMPLES; index += 1) {
      const sizeValue = (maxX * index) / SAMPLES;
      if (sizeValue <= 0) continue;
      const fraction = exitCostFraction(params, sizeValue, entry.liquidityUsd);
      if (fraction === null) continue;
      const percent = fraction * 100;
      if (percent > yMax) break;
      points.push(`${x(sizeValue).toFixed(1)},${y(percent).toFixed(1)}`);
    }
    return { entry, d: points.length > 1 ? `M${points.join(' L')}` : null };
  });

  const marker = exitCostFraction(params, sizeUsd, liquidityUsd);
  const markerY = marker === null ? null : y(marker * 100);
  const markerX = x(sizeUsd);

  const summary = [
    `At ${usd(sizeUsd)}, the model estimates ${marker === null ? 'no finite cost' : pct(marker * 100)} against a ${pct(limitPct, 0)} limit.`,
    `With half the pool depth, the same exit costs ${(() => {
      const shocked = exitCostFraction(params, sizeUsd, liquidityUsd * 0.5);
      return shocked === null ? 'an unknown amount' : pct(shocked * 100);
    })()}.`,
  ].join(' ');

  return (
    <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-base font-medium">Exit-cost curve</h2>
        <span className="text-xs text-[var(--muted)]">Size vs. cost, fitted model</span>
      </div>

      <ul className="mt-3 flex flex-wrap gap-x-4 gap-y-1 text-xs text-[var(--muted)]">
        {series.map((entry) => (
          <li key={entry.key} className="flex items-center gap-2">
            <svg width="22" height="8" aria-hidden="true">
              <line
                x1="0"
                y1="4"
                x2="22"
                y2="4"
                stroke={entry.color}
                strokeWidth="2"
                strokeDasharray={entry.dash}
              />
            </svg>
            {entry.label}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <svg width="22" height="8" aria-hidden="true">
            <line x1="0" y1="4" x2="22" y2="4" stroke="var(--muted)" strokeWidth="1" strokeDasharray="1 3" />
          </svg>
          Your {pct(limitPct, 0)} limit
        </li>
      </ul>

      <svg
        ref={svgRef}
 viewBox={`0 0 ${W} ${H}`}
        className="mt-2 h-auto w-full"
        role="img"
        aria-label={`Exit-cost curve. ${summary}`}
      >
        <rect
          x={PAD.left}
          y={PAD.top}
          width={W - PAD.left - PAD.right}
          height={H - PAD.top - PAD.bottom}
          fill="var(--raised)"
          rx="6"
        />

        {[0, 0.5, 1].map((fraction) => {
          const value = yMax * fraction;
          return (
            <g key={`y${fraction}`}>
              <line
                x1={PAD.left}
                x2={W - PAD.right}
                y1={y(value)}
                y2={y(value)}
                stroke="var(--line)"
                strokeWidth="1"
              />
              <text
                x={PAD.left - 8}
                y={y(value) + 3}
                textAnchor="end"
                fontSize="10"
                fill="var(--muted)"
                className="mono"
              >
                {pct(value, value < 10 ? 1 : 0)}
              </text>
            </g>
          );
        })}

        {[0, 0.5, 1].map((fraction) => {
          const value = maxX * fraction;
          return (
            <text
              key={`x${fraction}`}
              x={x(value)}
              y={H - PAD.bottom + 14}
              textAnchor={fraction === 0 ? 'start' : fraction === 1 ? 'end' : 'middle'}
              fontSize="10"
              fill="var(--muted)"
              className="mono"
            >
              {usd(value)}
            </text>
          );
        })}

        <line
          x1={PAD.left}
          x2={W - PAD.right}
          y1={y(limitPct)}
          y2={y(limitPct)}
          stroke="var(--muted)"
          strokeWidth="1"
          strokeDasharray="1 3"
        />

        {paths.map(({ entry, d }) =>
          d ? (
            <path
              key={entry.key}
              d={d} data-draw="1"
              fill="none"
              stroke={entry.color}
              strokeWidth="2"
              strokeDasharray={entry.dash}
              strokeLinecap="round"
            />
          ) : null,
        )}

        {markerY !== null && markerX <= W - PAD.right && (
          <g>
            <line
              x1={markerX}
              x2={markerX}
              y1={markerY}
              y2={H - PAD.bottom}
              stroke="var(--text)"
              strokeWidth="1"
              strokeDasharray="2 2"
            />
            <circle cx={markerX} cy={markerY} r="4" fill="var(--accent)" stroke="var(--surface)" strokeWidth="1.5" />
          </g>
        )}
      </svg>

      <p className="mt-2 text-xs text-[var(--muted)]">{summary}</p>
    </section>
  );
}
