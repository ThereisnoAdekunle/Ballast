import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { PortfolioRow } from '@core/types';
import type { Health, WalletResponse } from '../lib/api';
import { getWallet } from '../lib/api';
import { trackWalletView } from '../lib/metrics';
import { num, pct, shortAddress, usd, utcTime } from '../lib/format';
import { Badge, verdictTone } from '../components/Badge';
import { LimitSegment } from '../components/LimitSegment';
import { StatePanel, StatCard } from '../components/StatePanel';
import { STRESS_OPTIONS, type Settings } from '../lib/settings';

function Row({ row }: { row: PortfolioRow }) {
 const risk = row.risk;
 return (
  <div className="grid gap-2 border-b border-[var(--line)] px-1 py-3 last:border-b-0 sm:grid-cols-[minmax(0,1fr)_110px_110px_120px] sm:items-center sm:gap-3">
   <div className="min-w-0">
    <div className="truncate font-medium">{row.symbol}</div>
    <div className="mono truncate text-xs text-[var(--muted)]">{shortAddress(row.mint)}</div>
   </div>
   <div className="mono text-sm sm:text-right">{num(row.amount, 4)}</div>
   <div className="mono text-sm sm:text-right">{usd(row.valueUsd)}</div>
   <div className="flex items-center justify-between gap-2 sm:justify-end">
    <span className="mono text-sm text-[var(--muted)]">
     {risk ? pct(risk.exitCostPct) : 'not assessed'}
    </span>
    {risk ? (
     <Badge tone={verdictTone(risk.verdict)}>{risk.verdict}</Badge>
    ) : (
     <Badge tone="neutral">NO DATA</Badge>
    )}
    <a
     href={`#/check?mint=${encodeURIComponent(row.mint)}&size=${Math.round(row.valueUsd ?? 0)}`}
     className="text-xs text-[var(--accent)] underline underline-offset-2"
    >
     Sell →
    </a>
   </div>
  </div>
 );
}

export function Wallet({
 health,
 settings,
 onSettings,
}: {
 health: Health | null;
 settings: Settings;
 onSettings: (next: Settings) => void;
}) {
 const [address, setAddress] = useState('');
 const [submitted, setSubmitted] = useState('');
 const [limitPct, setLimitPct] = useState(settings.limitPct);
 const [data, setData] = useState<WalletResponse | null>(null);
 const [error, setError] = useState<string | null>(null);
 const [busy, setBusy] = useState(false);
 const [elapsed, setElapsed] = useState(0);
 const [reloadToken, setReloadToken] = useState(0);
 const abortRef = useRef<AbortController | null>(null);

 useEffect(() => {
  if (!submitted) return;
  const controller = new AbortController();
  abortRef.current?.abort();
  abortRef.current = controller;
  setBusy(true);
  setError(null);
  setElapsed(0);
  const timer = window.setInterval(() => setElapsed((s) => s + 1), 1000);
  getWallet(submitted, limitPct, controller.signal)
   .then((response) => {
    window.clearInterval(timer);
    setData(response);
    setBusy(false);
    trackWalletView();
   })
   .catch((cause: unknown) => {
    window.clearInterval(timer);
    if (controller.signal.aborted) return;
    setError(cause instanceof Error ? cause.message : String(cause));
    setBusy(false);
   });
  return () => {
   window.clearInterval(timer);
   controller.abort();
  };
 }, [submitted, limitPct, reloadToken]);

 function submit(event: FormEvent) {
  event.preventDefault();
  const value = address.trim();
  if (!value) return;
  if (value === submitted) {
   setReloadToken((token) => token + 1);
  } else {
   setData(null);
   setSubmitted(value);
  }
 }

 const demo = health?.mode === 'demo';
 const portfolio = data?.portfolio ?? null;

 return (
  <div className="space-y-6">
   <section className="lift rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
    <h1 className="text-base font-medium">Read a wallet</h1>
    <p className="mt-1 text-sm text-[var(--muted)]">
     Paste a Solana address to see every SPL token it holds, what each one is worth, and what
     exiting each position would cost at your limit. The address is only used for this
     request; nothing is stored.
    </p>
    <form className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end" onSubmit={submit}>
     <div className="flex-1">
      <label htmlFor="wallet" className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
       Wallet address
      </label>
      <input
       id="wallet"
       value={address}
       onChange={(event) => setAddress(event.target.value)}
       placeholder="Solana wallet address"
       autoComplete="off"
       spellCheck={false}
       className="mono mt-1 min-h-11 w-full rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--bg)] px-3 text-sm"
      />
     </div>
     <LimitSegment value={limitPct} onChange={setLimitPct} />
     <button
      type="submit"
      disabled={busy || demo === true || address.trim().length < 32}
      className="min-h-11 rounded-[var(--radius-s)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-fg)] disabled:opacity-50"
     >
      {busy ? 'Reading…' : 'Read wallet'}
     </button>
    </form>
    <p className="mt-2 text-xs text-[var(--muted)]">
     SPL tokens only. Native SOL is not counted, so the total shown is a floor, not a
     valuation of the whole wallet.
    </p>
   </section>

   <section className="lift rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
    <h2 className="text-base font-medium">Settings</h2>
    <p className="mt-1 text-sm text-[var(--muted)]">
     Kept in this browser only, never sent anywhere. The default limit seeds the Check
     screen and this wallet read; the stress scenario picks which liquidity drop the Check
     screen highlights.
    </p>
    <div className="mt-4 grid gap-6 sm:grid-cols-2">
     <div>
      <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
       Default exit-cost limit
      </div>
      <div className="mt-2">
       <LimitSegment
        value={settings.limitPct}
        onChange={(next) => {
         setLimitPct(next);
         onSettings({ ...settings, limitPct: next });
        }}
       />
      </div>
     </div>
     <div>
      <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
       Stress scenario
      </div>
      <div className="mt-2 flex flex-wrap gap-2">
       {STRESS_OPTIONS.map((drop) => {
        const active = settings.stressDropPct === drop;
        return (
         <button
          key={drop}
          type="button"
          aria-pressed={active}
          onClick={() => onSettings({ ...settings, stressDropPct: drop })}
          className={`min-h-11 rounded-[var(--radius-s)] border px-3 text-sm ${
           active
            ? 'border-[var(--accent)] font-medium'
            : 'border-[var(--line)] text-[var(--muted)]'
          }`}
         >
          Liquidity −{Math.round(drop * 100)}%
         </button>
        );
       })}
      </div>
     </div>
    </div>
   </section>

   {demo && (
    <StatePanel
     variant="unavailable"
     title="The wallet dashboard needs live data"
     detail="Demo mode serves recorded token samples. There are no recorded wallets, and Tailguard will not invent one. Add a CoinGecko key to .env and restart to use this screen."
    />
   )}

   {!demo && !submitted && (
    <StatePanel
     variant="empty"
     title="No wallet loaded"
     detail="Paste an address above to see exit costs per holding."
    />
   )}

   {busy && !portfolio && (
    <StatePanel
     variant="loading"
     title={`Reading the wallet… ${elapsed}s`}
     detail="Each holding is priced from CoinGecko and assessed with the same exit model. Only the 15 largest by value are fully assessed; the rest are priced only. On a public Solana RPC this can take ~20s per token — add a free Helius/QuickNode URL to .env (SOLANA_RPC_URL) to speed it up."
    />
   )}

   {error && (
    <StatePanel
     variant="error"
     title="That wallet could not be read"
     detail={error}
     onRetry={() => setReloadToken((token) => token + 1)}
    />
   )}

   {portfolio && (
    <>
     <section className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
      <StatCard
       label="Total value"
       value={usd(portfolio.totalValueUsd)}
       source={
        portfolio.totalValueUsd === null
         ? 'withheld: at least one holding has no price'
         : 'CoinGecko · SOL RPC balances'
       }
      />
      <StatCard
       label="Estimated exit cost"
       value={usd(portfolio.exitCostUsd)}
       source={
        portfolio.exitCostUsd === null
         ? 'withheld: at least one holding is unassessed'
         : 'model × pool depth'
       }
      />
      <StatCard
       label="Holdings"
       value={String(portfolio.holdingsCount)}
       source={`as of ${utcTime(portfolio.asOf)}`}
      />
      <StatCard
       label={`At risk (limit ${pct(limitPct, 0)})`}
       value={String(portfolio.atRiskCount)}
       source="WARN or BLOCK verdicts"
      />
     </section>

     {portfolio.problems.length > 0 && (
      <section className="lift rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
       <h2 className="text-sm font-medium">What this total leaves out</h2>
       <ul className="mt-2 list-disc space-y-1 pl-6 text-sm text-[var(--muted)]">
        {portfolio.problems.map((problem) => (
         <li key={problem}>{problem}</li>
        ))}
       </ul>
      </section>
     )}

     {portfolio.needsAttention.length > 0 && (
      <section className="rounded-[var(--radius-m)] border border-[var(--warn)] bg-[var(--warn-bg)] p-6">
       <h2 className="text-base font-medium">Needs attention first</h2>
       <p className="mt-1 text-sm text-[var(--muted)]">
        Ordered by the dollars each exit would cost, not by portfolio weight: a small
        position in a thin pool can cost more to leave than a large one in a deep pool.
       </p>
       <div className="mt-2">
        {portfolio.needsAttention.map((row) => (
         <Row key={row.mint} row={row} />
        ))}
       </div>
      </section>
     )}

     <section className="lift rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
       <h2 className="text-base font-medium">Holdings</h2>
       <span className="text-xs text-[var(--muted)]">
        wallet {shortAddress(portfolio.wallet)} · as of {utcTime(portfolio.asOf)}
       </span>
      </div>

      <div className="mt-2 hidden text-xs uppercase tracking-wide text-[var(--muted)] sm:grid sm:grid-cols-[minmax(0,1fr)_110px_110px_120px] sm:gap-3 sm:px-1">
       <span>Token</span>
       <span className="text-right">Amount</span>
       <span className="text-right">Value</span>
       <span className="text-right">Exit cost · verdict</span>
      </div>

      <div className="mt-1">
       {portfolio.rows.map((row) => (
        <Row key={row.mint} row={row} />
       ))}
       {portfolio.rows.length === 0 && (
        <p className="py-4 text-sm text-[var(--muted)]">
         This wallet holds no SPL tokens with a non-zero balance.
        </p>
       )}
      </div>
     </section>

     {data && data.unassessedMints.length > 0 && (
      <p className="px-1 text-xs text-[var(--muted)]">
       {data.unassessedMints.length} holding
       {data.unassessedMints.length === 1 ? ' was' : 's were'} not assessed in this pass
       (the per-request cap): <span className="mono">{data.unassessedMints.join(', ')}</span>.
       Their value is counted in the total; their exit cost is not.
      </p>
     )}
    </>
   )}
  </div>
 );
}
