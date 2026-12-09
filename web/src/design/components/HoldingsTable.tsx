import { useState } from 'react';
import type { WalletHoldingRow } from '../types/ui';
import { VerdictBadge } from './VerdictBadge';

interface HoldingsTableProps {
  rows: WalletHoldingRow[];
  onCheckHolding: (mint: string, sizeUsd: number) => void;
  /** Called when the user clicks the token cell to open a position's detail. */
  onSelectRow?: (row: WalletHoldingRow) => void;
}

type SortKey = 'value' | 'exitCost' | 'stress50';

function fmtUsd(val: number | null): string {
  if (val === null) return 'Unavailable';
  return `$${val.toLocaleString(undefined, { maximumFractionDigits: 0 })}`;
}

function fmtPct(val: number | null): string {
  if (val === null) return 'Unavailable';
  return `${val.toFixed(2)}%`;
}

export function HoldingsTable({ rows, onCheckHolding, onSelectRow }: HoldingsTableProps) {
  const [sortKey, setSortKey] = useState<SortKey>('value');

  if (rows.length === 0) {
    return (
      <div className="p-6 bg-surface border border-border rounded-lg text-sm text-muted">
        No SPL token holdings found for this wallet.
      </div>
    );
  }

  const sorted = [...rows].sort((a, b) => {
    if (sortKey === 'exitCost') {
      return (b.exitCostPct.value ?? -1) - (a.exitCostPct.value ?? -1);
    }
    if (sortKey === 'stress50') {
      return (b.stress50Pct.value ?? -1) - (a.stress50Pct.value ?? -1);
    }
    return (b.balanceUsd.value ?? -1) - (a.balanceUsd.value ?? -1);
  });

  return (
    <div className="bg-surface border border-border rounded-lg overflow-x-auto">
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-b border-border">
        <span className="text-xs text-muted font-mono-num">
          {rows.length} holdings evaluated
        </span>
        <div className="flex items-center gap-1 text-xs">
          <span className="text-text-quiet mr-1.5">Sort by:</span>
          {(
            [
              ['value', 'Value'],
              ['exitCost', 'Exit cost'],
              ['stress50', '-50% stress'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setSortKey(key)}
              className={`px-2.5 py-1 rounded-md border interactive-transition ${
                sortKey === key
                  ? 'border-accent-border bg-accent-tint text-accent font-medium'
                  : 'border-border text-muted hover:text-text'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      <table className="w-full border-collapse text-left min-w-[720px]">
        <thead>
          <tr className="border-b border-border text-xs text-muted bg-bg/50">
            <th className="py-3 px-4 font-medium">Token</th>
            <th className="py-3 px-4 font-medium text-right">Value</th>
            <th className="py-3 px-4 font-medium text-right">Exit cost</th>
            <th className="py-3 px-4 font-medium text-right">Max safe size</th>
            <th className="py-3 px-4 font-medium text-right">-50% stress</th>
            <th className="py-3 px-4 font-medium">Verdict</th>
            <th className="py-3 px-4 font-medium text-right">Action</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-border">
          {sorted.map((row) => (
            <tr
              key={row.mint}
              className="hover:bg-surface-hover interactive-transition"
            >
              <td className="py-3 px-4">
                {onSelectRow ? (
                  <button type="button" onClick={() => onSelectRow(row)} className="text-left group">
                    <div className="text-sm font-semibold text-text group-hover:text-accent interactive-transition">
                      {row.symbol}
                    </div>
                    <div className="text-xs font-mono-num text-text-quiet">
                      {row.mint.slice(0, 4)}…{row.mint.slice(-4)}
                    </div>
                  </button>
                ) : (
                  <>
                    <div className="text-sm font-semibold text-text">{row.symbol}</div>
                    <div className="text-xs font-mono-num text-text-quiet">
                      {row.mint.slice(0, 4)}…{row.mint.slice(-4)}
                    </div>
                  </>
                )}
              </td>
              <td className="py-3 px-4 text-sm font-mono-num text-right text-text">
                {fmtUsd(row.balanceUsd.value)}
              </td>
              <td className="py-3 px-4 text-sm font-mono-num text-right text-text">
                {fmtPct(row.exitCostPct.value)}
              </td>
              <td className="py-3 px-4 text-sm font-mono-num text-right text-muted">
                {fmtUsd(row.maxSafeSizeUsd.value)}
              </td>
              <td className="py-3 px-4 text-sm font-mono-num text-right text-warn">
                {fmtPct(row.stress50Pct.value)}
              </td>
              <td className="py-3 px-4">
                <VerdictBadge verdict={row.verdict} size="sm" />
              </td>
              <td className="py-3 px-4 text-right">
                <button
                  type="button"
                  onClick={() => onCheckHolding(row.mint, row.balanceUsd.value ?? 1000)}
                  className="px-3 py-1 text-xs font-medium border border-border-strong bg-surface-elevated rounded-md text-text hover:border-accent-border hover:text-accent interactive-transition"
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
