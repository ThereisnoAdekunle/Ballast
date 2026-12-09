import { useEffect, useState } from 'react';
import type { DataSource } from '../types/ui';

interface ProvenanceMetaProps {
  source: DataSource;
  timestampIso: string | null;
  isEstimate?: boolean;
  compact?: boolean;
}

export function formatUtcTime(iso: string | null): string {
  if (!iso) return 'No timestamp';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return 'No timestamp';
  return `${d.toISOString().slice(11, 19)} UTC`;
}

export function formatRelativeTime(iso: string | null, nowMs: number): string {
  if (!iso) return 'unavailable';
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return 'unavailable';
  const diffSec = Math.max(0, Math.floor((nowMs - t) / 1000));
  if (diffSec < 10) return 'just now';
  if (diffSec < 60) return `${diffSec}s ago`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}m ago`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}h ago`;
  return `${Math.floor(diffHr / 24)}d ago`;
}

const SOURCE_STYLE: Record<DataSource, string> = {
  CoinGecko: 'border-border-strong bg-surface-elevated text-text',
  'Solana RPC': 'border-border-strong bg-surface-elevated text-text',
  Jupiter: 'border-border-strong bg-surface-elevated text-text',
  Model: 'border-border bg-bg text-muted',
};

export function SourceBadge({ source }: { source: DataSource }) {
  return (
    <span
      className={`inline-flex items-center px-1.5 py-0.5 text-[11px] font-mono-num rounded border ${SOURCE_STYLE[source]}`}
    >
      {source}
    </span>
  );
}

export function ProvenanceMeta({
  source,
  timestampIso,
  isEstimate,
  compact = false,
}: ProvenanceMetaProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 15_000);
    return () => clearInterval(id);
  }, []);

  const rel = formatRelativeTime(timestampIso, nowMs);
  const utc = formatUtcTime(timestampIso);

  return (
    <span className="inline-flex flex-wrap items-center gap-1.5 text-[11px] text-text-quiet font-mono-num">
      <SourceBadge source={source} />
      <time
        dateTime={timestampIso ?? undefined}
        title={timestampIso ? `${utc} (${timestampIso})` : 'Timestamp unavailable'}
        className="text-muted"
      >
        {compact ? rel : `${rel} · ${utc}`}
      </time>
      {isEstimate && (
        <span className="px-1.5 py-0.5 rounded border border-border bg-bg text-muted">
          Estimate
        </span>
      )}
    </span>
  );
}
