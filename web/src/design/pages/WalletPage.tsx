import { useEffect, useMemo, useState } from 'react';
import type { PortfolioRow } from '@core/types';
import { getWallet, type WalletResponse } from '../../lib/api';
import type { ConnectedWallet } from '../../lib/wallet';
import { usd } from '../../lib/format';
import { loadSettings, saveSettings, loadHistory } from '../lib/storage';
import { HoldingsTable } from '../components/HoldingsTable';
import { StatValue } from '../components/StatValue';
import { IconWallet } from '../components/Icons';
import type { ExitLimitPct, HistoryEntry, StressCase, WalletHoldingRow } from '../types/ui';

const LIMITS: ExitLimitPct[] = [2, 5, 10];

function toDesignVerdict(v: 'CLEAR' | 'WARN' | 'BLOCK' | 'UNAVAILABLE' | undefined): WalletHoldingRow['verdict'] {
  if (!v || v === 'UNAVAILABLE') return null;
  return v;
}

function stressFor(row: PortfolioRow, drop: 0.3 | 0.5): number | null {
  const point = row.risk?.stress.find((s) => Math.abs(s.dropPct - drop) < 1e-6);
  return point?.exitCostPct ?? null;
}

function toHoldingRow(row: PortfolioRow): WalletHoldingRow {
  const risk = row.risk;
  const asOf = risk?.asOf ?? null;
  const modelSource = { source: 'Model' as const, timestampIso: asOf, isEstimate: true };
  return {
    mint: row.mint,
    symbol: row.symbol,
    balanceUi: row.amount,
    balanceUsd: { value: row.valueUsd, source: 'CoinGecko', timestampIso: asOf },
    exitCostPct: { value: risk?.exitCostPct ?? null, ...modelSource },
    exitCostUsd: { value: risk?.exitCostUsd ?? null, ...modelSource },
    maxSafeSizeUsd: { value: risk?.maxSafeSizeUsd ?? null, ...modelSource },
    stress30Pct: { value: stressFor(row, 0.3), ...modelSource },
    stress50Pct: { value: stressFor(row, 0.5), ...modelSource },
    verdict: toDesignVerdict(risk?.verdict),
    reasons: (risk?.signals ?? [])
      .filter((s) => s.status === 'WARN' || s.status === 'RISK')
      .map((s) => ({ message: `${s.label}: ${s.value}`, source: s.source, timestampIso: s.fetchedAt })),
    flags: (risk?.signals ?? []).map((s) => ({
      id: s.key,
      label: s.label,
      status: s.status === 'OK' ? 'ok' : s.status === 'UNAVAILABLE' ? 'unavailable' : 'caution',
      valueText: s.value,
      source: s.source,
      timestampIso: s.fetchedAt,
    })),
  };
}

export function WalletPage({
  wallet,
  onConnect,
  onCheckHolding,
}: {
  wallet: ConnectedWallet | null;
  onConnect: () => void;
  onCheckHolding: (mint: string, sizeUsd: number) => void;
}) {
  const walletKey = wallet?.address ?? 'demo';
  const [limitPct, setLimitPct] = useState<ExitLimitPct>(() => loadSettings(walletKey).defaultLimitPct);
  const [data, setData] = useState<WalletResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<HistoryEntry[]>([]);

  useEffect(() => {
    setHistory(loadHistory(walletKey));
  }, [walletKey]);

  useEffect(() => {
    if (!wallet) {
      setData(null);
      return;
    }
    const controller = new AbortController();
    setBusy(true);
    setError(null);
    getWallet(wallet.address, limitPct, controller.signal)
      .then((response) => {
        setData(response);
        setBusy(false);
      })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setData(null);
        setError(cause instanceof Error ? cause.message : String(cause));
        setBusy(false);
      });
    return () => controller.abort();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wallet?.address, limitPct]);

  const rows = useMemo<WalletHoldingRow[]>(
    () => (data ? data.portfolio.rows.map(toHoldingRow) : []),
    [data],
  );

  function changeLimit(next: ExitLimitPct) {
    setLimitPct(next);
    saveSettings(walletKey, { ...loadSettings(walletKey), defaultLimitPct: next });
  }

  if (!wallet) {
    return (
      <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-16 flex flex-col items-center gap-4 text-center">
        <IconWallet className="w-8 h-8 text-text-quiet" />
        <h1 className="text-xl font-semibold text-text">Connect a wallet to review your holdings</h1>
        <p className="text-sm text-muted max-w-prose">
          Tailguard reads your SPL token balances and models the exit cost of each position. Your key
          never leaves your wallet.
        </p>
        <button
          type="button"
          onClick={onConnect}
          className="h-11 px-5 bg-accent text-bg text-sm font-medium rounded-lg interactive-transition"
        >
          Connect wallet
        </button>
      </main>
    );
  }

  const portfolio = data?.portfolio ?? null;

  return (
    <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1.5">
          <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text">My wallet</h1>
          <span className="text-xs font-mono-num text-text-quiet">
            {wallet.name} · {wallet.address.slice(0, 4)}…{wallet.address.slice(-4)}
          </span>
        </div>
        <div className="flex items-center gap-1 p-1 bg-bg border border-border rounded-lg">
          <span className="px-2 text-xs text-text-quiet">Limit</span>
          {LIMITS.map((l) => (
            <button
              key={l}
              type="button"
              onClick={() => changeLimit(l)}
              className={`px-2.5 py-1 text-xs font-mono-num rounded-md interactive-transition ${
                limitPct === l
                  ? 'bg-accent-tint text-accent border border-accent-border font-medium'
                  : 'text-muted hover:text-text border border-transparent'
              }`}
            >
              {l}%
            </button>
          ))}
        </div>
      </header>

      {error && (
        <div className="px-4 py-3 bg-surface border border-border rounded-lg text-sm text-block">{error}</div>
      )}

      {portfolio && (
        <section className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 bg-surface border border-border rounded-lg">
            <StatValue
              label="Total value"
              size="hero"
              metric={{ value: portfolio.totalValueUsd !== null ? usd(portfolio.totalValueUsd) : null, source: 'CoinGecko', timestampIso: portfolio.asOf }}
            />
          </div>
          <div className="p-5 bg-surface border border-border rounded-lg">
            <StatValue
              label="Exit cost if sold now"
              metric={{ value: portfolio.exitCostUsd !== null ? usd(portfolio.exitCostUsd) : null, source: 'Model', timestampIso: portfolio.asOf, isEstimate: true }}
            />
          </div>
          <div className="p-5 bg-surface border border-border rounded-lg">
            <StatValue
              label="Holdings at risk"
              metric={{ value: `${portfolio.atRiskCount} of ${portfolio.holdingsCount}`, source: 'Model', timestampIso: portfolio.asOf, isEstimate: true }}
            />
          </div>
        </section>
      )}

      <HoldingsTable rows={rows} onCheckHolding={onCheckHolding} />

      {data && data.unassessedMints.length > 0 && (
        <p className="text-xs text-muted">
          {data.unassessedMints.length} position{data.unassessedMints.length === 1 ? '' : 's'} could not be
          assessed (no liquidity, no model, or data unavailable).
        </p>
      )}

      {history.length > 0 && (
        <section className="flex flex-col gap-3">
          <h2 className="text-base font-semibold text-text">Recent activity</h2>
          <ul className="divide-y divide-border bg-surface border border-border rounded-lg overflow-hidden">
            {history.slice(0, 8).map((entry) => (
              <li key={entry.id} className="px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-sm">
                <span className="text-text">{entry.action} · {entry.symbol}</span>
                <span className="text-xs font-mono-num text-text-quiet">
                  {usd(entry.sizeUsd)} · {new Date(entry.timestampIso).toLocaleString()}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {busy && !data && <p className="text-sm text-muted">Loading holdings…</p>}
    </main>
  );
}