import { useEffect, useState } from 'react';
import { getWallet } from '../lib/api';
import type { PortfolioSummary } from '@core/types';

interface Props {
  settings: { limitPct: number };
}

export function Portfolio({ settings }: Props) {
  const [address, setAddress] = useState('');
  const [portfolio, setPortfolio] = useState<PortfolioSummary | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    const trimmed = address.trim();
    if (!trimmed) return;
    setLoading(true);
    setError(null);
    try {
      const result = await getWallet(trimmed, settings.limitPct);
      setPortfolio(result.portfolio);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
      setPortfolio(null);
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    // Allow deep-link prefill: #/portfolio?address=...
    const match = window.location.hash.match(/address=([^&]+)/);
    if (match && match[1]) {
      const decoded = decodeURIComponent(match[1]);
      setAddress(decoded);
    }
  }, []);

  return (
    <section className="space-y-6">
      <header className="space-y-1">
        <h1 className="text-[24px] font-medium tracking-tight">Portfolio</h1>
        <p className="text-[14px] text-[var(--muted)]">
          Track exit costs per holding. Paste a Solana address to load.
        </p>
      </header>

      <form
        className="flex gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void load();
        }}
      >
        <input
          value={address}
          onChange={(event) => setAddress(event.target.value)}
          placeholder="Solana wallet address"
          className="flex-1 rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] px-3 py-2 text-[14px] mono focus:outline-none"
        />
        <button
          type="submit"
          disabled={loading}
          className="rounded-[var(--radius-m)] bg-[var(--accent)] px-4 py-2 text-[14px] font-medium text-[var(--accent-fg)] disabled:opacity-50"
        >
          {loading ? 'Loading…' : 'Load'}
        </button>
      </form>

      {error && (
        <div className="rounded-[var(--radius-m)] border border-[var(--block)] bg-[var(--block-bg)] px-4 py-3 text-[14px]">
          {error}
        </div>
      )}

      {portfolio && (
        <div className="space-y-4">
          <div className="flex items-baseline justify-between">
            <span className="text-[12px] uppercase text-[var(--muted)]">Total value</span>
            <span className="mono text-[20px] font-medium">
              {portfolio.totalValueUsd !== null
                ? `$${portfolio.totalValueUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}`
                : 'Unavailable'}
            </span>
          </div>
          <div className="overflow-x-auto rounded-[var(--radius-m)] border border-[var(--line)]">
            <table className="w-full text-[13px]">
              <thead className="bg-[var(--raised)] text-[var(--muted)]">
                <tr>
                  <th className="px-3 py-2 text-left">Token</th>
                  <th className="px-3 py-2 text-right">Balance</th>
                  <th className="px-3 py-2 text-right">Value USD</th>
                  <th className="px-3 py-2 text-right">Exit cost</th>
                </tr>
              </thead>
              <tbody>
                {portfolio.rows.map((row) => (
                  <tr key={row.mint} className="border-t border-[var(--line)]">
                    <td className="px-3 py-2">
                      {row.symbol || row.mint.slice(0, 6)}
                    </td>
                    <td className="px-3 py-2 text-right mono">
                      {row.amount.toLocaleString('en-US', { maximumFractionDigits: 4 })}
                    </td>
                    <td className="px-3 py-2 text-right mono">
                      {row.valueUsd !== null ? `$${row.valueUsd.toLocaleString('en-US', { maximumFractionDigits: 2 })}` : 'Unavailable'}
                    </td>
                    <td className="px-3 py-2 text-right mono">
                      {row.risk?.exitCostPct !== null && row.risk?.exitCostPct !== undefined
                        ? `${row.risk.exitCostPct.toFixed(2)}%`
                        : 'Unavailable'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </section>
  );
}