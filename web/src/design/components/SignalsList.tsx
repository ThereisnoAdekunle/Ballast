import type { DataSource } from '../types/ui';
import {
  IconCheckCircle,
  IconUnavailable,
  IconWarnTriangle,
} from './Icons';
import { ProvenanceMeta } from './ProvenanceMeta';

export interface SignalRowItem {
  id: string;
  label: string;
  valueText: string | null;
  statusText: string;
  status: 'ok' | 'caution' | 'unavailable';
  source: DataSource;
  timestampIso: string | null;
  detail?: string;
}

interface SignalsListProps {
  rows: SignalRowItem[];
}

export function SignalsList({ rows }: SignalsListProps) {
  return (
    <section
      aria-label="On-chain and market signals"
      className="bg-surface border border-border rounded-lg overflow-hidden"
    >
      <div className="px-5 py-3.5 border-b border-border flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-text">Risk &amp; liquidity signals</h2>
          <p className="text-xs text-muted">
            Verified directly from CoinGecko Onchain, Solana RPC, and Jupiter — missing fields render as Unavailable
          </p>
        </div>
        <span className="text-xs font-mono-num text-text-quiet">{rows.length} checks</span>
      </div>

      <ul className="divide-y divide-border m-0 p-0 list-none">
        {rows.map((row) => {
          const isUnavailable = row.status === 'unavailable' || row.valueText === null;
          const isCaution = row.status === 'caution';

          return (
            <li
              key={row.id}
              className="px-5 py-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 hover:bg-surface-hover interactive-transition"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="mt-0.5 shrink-0">
                  {isUnavailable ? (
                    <IconUnavailable className="w-4 h-4 text-text-quiet" />
                  ) : isCaution ? (
                    <IconWarnTriangle className="w-4 h-4 text-warn" />
                  ) : (
                    <IconCheckCircle className="w-4 h-4 text-clear" />
                  )}
                </div>

                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-medium text-text">{row.label}</span>
                    <span
                      className={`text-sm font-mono-num font-medium ${
                        isUnavailable
                          ? 'text-text-quiet'
                          : isCaution
                          ? 'text-warn'
                          : 'text-text'
                      }`}
                    >
                      {isUnavailable ? 'Unavailable' : row.valueText}
                    </span>
                  </div>
                  <p className="text-xs text-muted mt-0.5">{row.statusText}</p>
                  {row.detail && (
                    <details className="mt-1 text-xs text-text-quiet">
                      <summary className="cursor-pointer select-none hover:text-muted inline">
                        Inspect raw address / detail
                      </summary>
                      <p className="mt-1 font-mono-num break-all text-muted">{row.detail}</p>
                    </details>
                  )}
                </div>
              </div>

              <div className="sm:text-right shrink-0 pl-7 sm:pl-0">
                <ProvenanceMeta
                  source={row.source}
                  timestampIso={row.timestampIso}
                  compact
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
