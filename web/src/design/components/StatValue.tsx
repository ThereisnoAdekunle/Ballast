import type { AttributedValue } from '../types/ui';
import { ProvenanceMeta } from './ProvenanceMeta';

interface StatValueProps {
  label: string;
  metric: AttributedValue<string>;
  size?: 'hero' | 'card';
  subValue?: string | null;
  compactMeta?: boolean;
}

export function StatValue({
  label,
  metric,
  size = 'card',
  subValue,
  compactMeta = false,
}: StatValueProps) {
  const isMissing = metric.value === null;
  const valueClass =
    size === 'hero'
      ? 'text-4xl sm:text-5xl font-semibold tracking-tight leading-none'
      : 'text-2xl font-semibold tracking-tight leading-tight';

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs font-medium text-muted">{label}</span>
        {metric.detail && (
          <details className="text-xs text-muted">
            <summary className="cursor-pointer select-none hover:text-text interactive-transition">
              Detail
            </summary>
            <p className="mt-1 text-xs text-muted font-mono-num break-all">{metric.detail}</p>
          </details>
        )}
      </div>

      <div className="flex flex-wrap items-baseline gap-2.5">
        <div
          className={`${valueClass} font-mono-num ${isMissing ? 'text-text-quiet' : 'text-text'}`}
        >
          {isMissing ? 'Unavailable' : metric.value}
        </div>
        {subValue && !isMissing && (
          <span className="text-sm font-mono-num text-muted">{subValue}</span>
        )}
      </div>

      <ProvenanceMeta
        source={metric.source}
        timestampIso={metric.timestampIso}
        isEstimate={metric.isEstimate}
        compact={compactMeta}
      />
    </div>
  );
}
