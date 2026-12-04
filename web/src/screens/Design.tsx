import { useState } from 'react';
import type { ReactNode } from 'react';
import type { RiskResult, Signal, Verdict } from '@core/types';
import type { GuardDecision } from '@core/guard';
import type { GuardQuote } from '../lib/api';
import { Badge, statusTone, verdictTone } from '../components/Badge';
import { ExitCurve } from '../components/ExitCurve';
import { LimitSegment } from '../components/LimitSegment';
import { SignalRow } from '../components/SignalRow';
import { SizeSlider } from '../components/SizeSlider';
import { StatePanel, StatCard } from '../components/StatePanel';
import { SwapGuard } from '../components/SwapGuard';
import { SwapPanel } from '../components/SwapPanel';
import { VerdictCard } from '../components/VerdictCard';
import { WalletMenu } from '../components/WalletMenu';
import type { ConnectedWallet } from '../lib/wallet';

/**
 * Design gallery. Every component, in every state, in both themes.
 *
 * The fixtures below are hand-written demo values used only on this page so the states can be
 * seen side by side. They are not measurements and never reach the Check screen.
 */

const AS_OF = '2026-12-02T10:15:00.000Z';

function fixture(
  verdict: Verdict,
  exitCostPct: number | null,
  overrides: Partial<RiskResult> = {},
): RiskResult {
  return {
    mint: 'FixtureMint111111111111111111111111111111',
    sizeUsd: 5_000,
    limitPct: 2,
    exitCostPct,
    exitCostUsd: exitCostPct === null ? null : Math.round(50 * exitCostPct * 100) / 100,
    maxSafeSizeUsd: verdict === 'CLEAR' ? 12_400 : 1_180,
    verdict,
    stress:
      exitCostPct === null
        ? []
        : [
            { dropPct: 0.3, exitCostPct: exitCostPct * 1.7, verdict: 'BLOCK' },
            { dropPct: 0.5, exitCostPct: exitCostPct * 2.9, verdict: 'BLOCK' },
          ],
    signals: [],
    model: {
      name: 'Fixture fit',
      coefficient: 0.0042,
      exponent: 1.31,
      calibrated: true,
      note: 'Demo fixture, not a measured fit.',
    },
    asOf: AS_OF,
    problems: exitCostPct === null ? ['Demo fixture: no pool depth to fit against.'] : [],
    ...overrides,
  };
}

const RESULTS: { label: string; result: RiskResult }[] = [
  { label: 'CLEAR', result: fixture('CLEAR', 0.84) },
  { label: 'WARN', result: fixture('WARN', 3.1) },
  { label: 'BLOCK', result: fixture('BLOCK', 11.6) },
  {
    label: 'UNAVAILABLE',
    result: fixture('UNAVAILABLE', null, { maxSafeSizeUsd: null, model: null }),
  },
];

const SIGNALS: Signal[] = [
  {
    key: 'ok',
    label: 'Primary pool liquidity',
    value: '$842,000',
    status: 'OK',
    source: 'CoinGecko',
    fetchedAt: AS_OF,
  },
  {
    key: 'warn',
    label: 'Pool age',
    value: '4.2 d',
    status: 'WARN',
    source: 'CoinGecko',
    fetchedAt: AS_OF,
    note: 'Under 7 days. Depth can still leave quickly.',
  },
  {
    key: 'risk',
    label: 'Mint authority',
    value: 'Live',
    status: 'RISK',
    source: 'Solana RPC',
    fetchedAt: AS_OF,
    note: 'Supply can be printed by the holder of this key.',
  },
  {
    key: 'missing',
    label: 'Top 10 token accounts',
    value: 'Unavailable',
    status: 'UNAVAILABLE',
    source: 'Solana RPC',
    fetchedAt: AS_OF,
    note: 'The provider did not return holder data for this token.',
  },
];

/** Inert: the gallery never connects a real wallet or signs anything. */
const GALLERY_WALLET: ConnectedWallet = {
  name: 'Fixture wallet',
  address: 'FixtureWallet1111111111111111111111111111111',
  async signTransaction() {
    throw new Error('Gallery fixture: no wallet is attached.');
  },
  async disconnect() {},
};

const GUARD_QUOTE: GuardQuote = {
  inputMint: 'FixtureMint111111111111111111111111111111',
  outputMint: 'FixtureUsdc111111111111111111111111111111',
  sizeUsd: 5_000,
  quoteCostPct: 0.92,
  note: null,
  fetchedAt: AS_OF,
};

const GUARDS: { label: string; guard: GuardDecision; quote: GuardQuote }[] = [
  {
    label: 'Allowed',
    guard: {
      action: 'allow',
      reason: 'Estimated at 0.84% and quoted at 0.92%, within your 2% limit.',
      suggestedSizeUsd: null,
      mismatch: false,
    },
    quote: GUARD_QUOTE,
  },
  {
    label: 'Confirm — the quote disagrees',
    guard: {
      action: 'confirm',
      reason:
        "The live quote prices this exit at 3.40%, above the model's 1.10%. Confirm that you accept it.",
      suggestedSizeUsd: null,
      mismatch: true,
    },
    quote: { ...GUARD_QUOTE, quoteCostPct: 3.4 },
  },
  {
    label: 'Blocked',
    guard: {
      action: 'block',
      reason:
        'This exit is estimated at 11.60%, beyond your 2% limit. The largest size that clears it is $1,180.',
      suggestedSizeUsd: 1_180,
      mismatch: false,
    },
    quote: { ...GUARD_QUOTE, quoteCostPct: 12.4 },
  },
  {
    label: 'Blocked — nothing measured',
    guard: {
      action: 'block',
      reason:
        'Tailguard could not estimate this exit, so it will not pass the swap. Check again when the data is available.',
      suggestedSizeUsd: null,
      mismatch: false,
    },
    quote: {
      ...GUARD_QUOTE,
      quoteCostPct: null,
      note: 'Fixture: no live quote, so the decision comes from the model alone.',
    },
  },
];

function Section({ title, note, children }: { title: string; note?: string; children: ReactNode }) {
  return (
    <section className="space-y-3">
      <div>
        <h2 className="text-lg font-medium tracking-tight">{title}</h2>
        {note && <p className="text-sm text-[var(--muted)]">{note}</p>}
      </div>
      {children}
    </section>
  );
}

function Interactive() {
  const [size, setSize] = useState(5_000);
  const [limit, setLimit] = useState(2);
  return (
    <div className="grid gap-6 rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6 sm:grid-cols-2">
      <SizeSlider value={size} liquidityUsd={840_000} onChange={setSize} />
      <div className="space-y-4">
        <LimitSegment value={limit} onChange={setLimit} />
        <div>
          <div className="text-xs uppercase tracking-wide text-[var(--muted)]">Disabled slider</div>
          <SizeSlider value={size} liquidityUsd={null} onChange={setSize} disabled />
        </div>
      </div>
    </div>
  );
}

export function Design() {
  return (
    <div className="space-y-10">
      <header>
        <h1 className="text-xl font-medium tracking-tight">Design system</h1>
        <p className="mt-1 max-w-prose text-sm text-[var(--muted)]">
          Every component in every state, in both themes. Fixtures on this page are hand-written
          demo values so the states can be compared; they are not measurements. Toggle the theme
          in the header to check both palettes.
        </p>
      </header>

      <Section title="Badges" note="Verdict and signal tones. Text carries the meaning; colour only reinforces it.">
        <div className="flex flex-wrap gap-2">
          {(['CLEAR', 'WARN', 'BLOCK', 'UNAVAILABLE'] as Verdict[]).map((verdict) => (
            <Badge key={verdict} tone={verdictTone(verdict)}>
              {verdict}
            </Badge>
          ))}
          {(['OK', 'WARN', 'RISK', 'UNAVAILABLE'] as const).map((status) => (
            <Badge key={status} tone={statusTone(status)}>
              {status}
            </Badge>
          ))}
        </div>
      </Section>

      <Section title="Verdict cards" note="One per verdict. First on the page on mobile; never below the inputs.">
        <div className="grid gap-4 xl:grid-cols-2">
          {RESULTS.map(({ label, result }) => (
            <div key={label} className="space-y-1">
              <div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div>
              <VerdictCard result={result} onResize={() => undefined} />
            </div>
          ))}
        </div>
      </Section>

<Section title="Swap guard" note="The decision a swap must pass. Blocked offers only a resize; confirm needs an explicit accept; nothing here signs.">
 <div className="grid gap-4 xl:grid-cols-2">
 {GUARDS.map(({ label, guard, quote }) => (
 <div key={label} className="space-y-1">
 <div className="text-xs uppercase tracking-wide text-[var(--muted)]">{label}</div>
 <SwapGuard
 guard={guard}
 quote={quote}
 confirmed={false}
 busy={false}
 onConfirm={() => undefined}
 onResize={() => undefined}
 />
 </div>
 ))}
 </div>
 </Section>

<Section title="Sign the swap" note="No wallet, connected, demo, and sent. Gallery fixtures: these buttons never build or send a transaction.">
<div className="grid gap-4 xl:grid-cols-2">
<div className="space-y-1">
<div className="text-xs uppercase tracking-wide text-[var(--muted)]">No wallet</div>
<SwapPanel
  mint="FixtureMint111111111111111111111111111111"
  mintSymbol="FIXTURE"
  sizeUsd={5_000}
  limitPct={2}
  confirmed={false}
  wallet={null}
  demo={false}
  onConnect={() => undefined}
  preview
/>
</div>
<div className="space-y-1">
<div className="text-xs uppercase tracking-wide text-[var(--muted)]">Connected</div>
<SwapPanel
  mint="FixtureMint111111111111111111111111111111"
  mintSymbol="FIXTURE"
  sizeUsd={5_000}
  limitPct={2}
  confirmed={false}
  wallet={GALLERY_WALLET}
  demo={false}
  onConnect={() => undefined}
  preview
/>
</div>
<div className="space-y-1">
<div className="text-xs uppercase tracking-wide text-[var(--muted)]">Demo mode</div>
<SwapPanel
  mint="FixtureMint111111111111111111111111111111"
  mintSymbol="FIXTURE"
  sizeUsd={5_000}
  limitPct={2}
  confirmed={false}
  wallet={GALLERY_WALLET}
  demo
  onConnect={() => undefined}
  preview
/>
</div>
<div className="space-y-1">
<div className="text-xs uppercase tracking-wide text-[var(--muted)]">Sent</div>
<SwapPanel
  mint="FixtureMint111111111111111111111111111111"
  mintSymbol="FIXTURE"
  sizeUsd={5_000}
  limitPct={2}
  confirmed={false}
  wallet={GALLERY_WALLET}
  demo={false}
  onConnect={() => undefined}
  preview
  previewSignature="5gQZv7mYtTQ3sHk9pFJxLdW1bN6uR2cA4eK8wSzMvUqYtR7nDhP3jB2xLmF"
/>
</div>
</div>
</Section>

<Section title="Wallet connection" note="Discover, connect, and disconnect. A connected address is never used to sign here.">
<div className="flex flex-wrap items-start gap-6 rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
<div className="space-y-1">
<div className="text-xs uppercase tracking-wide text-[var(--muted)]">Disconnected</div>
<WalletMenu wallet={null} onWallet={() => undefined} />
</div>
<div className="space-y-1">
<div className="text-xs uppercase tracking-wide text-[var(--muted)]">Connected</div>
<WalletMenu wallet={GALLERY_WALLET} onWallet={() => undefined} />
</div>
</div>
</Section>

<Section title="Exit-cost curve" note="Drawn from the fitted model. The two dashed series apply liquidity shocks.">
        <div className="grid gap-4">
          <ExitCurve
            params={{ coefficient: 0.0042, exponent: 1.31 }}
            liquidityUsd={842_000}
            sizeUsd={5_000}
            limitPct={2}
          />
          <ExitCurve
            params={{ coefficient: 0.0042, exponent: 1.31 }}
            liquidityUsd={0}
            sizeUsd={5_000}
            limitPct={2}
          />
        </div>
      </Section>

      <Section title="Signal rows" note="OK, WARN, RISK and unavailable. Source and fetch time always visible.">
        <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
          {SIGNALS.map((signal) => (
            <SignalRow key={signal.key} signal={signal} />
          ))}
        </div>
      </Section>

      <Section title="Controls" note="44px targets, keyboard operable, exact entry alongside the slider.">
        <Interactive />
      </Section>

      <Section title="States" note="Loading, empty, error and unavailable are four different things.">
        <div className="grid gap-4 sm:grid-cols-2">
          <StatePanel variant="loading" title="Loading" />
          <StatePanel
            variant="empty"
            title="No token checked yet"
            detail="Enter a mint address to see the verdict, the curve and every signal."
          />
          <StatePanel
            variant="error"
            title="That check did not complete"
            detail="HTTP 503 — CoinGecko rate limit reached."
            onRetry={() => undefined}
          />
          <StatePanel
            variant="unavailable"
            title="No exit-cost curve"
            detail="The model has not been calibrated, so there is no verdict to give."
          />
        </div>
      </Section>

      <Section title="Stats" note="Values are preformatted, so a count is never rendered as money.">
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <StatCard label="Total value" value="$12,480.20" source="CoinGecko · SOL RPC balances" />
          <StatCard label="Estimated exit cost" value="Unavailable" source="withheld: one holding is unassessed" />
          <StatCard label="Holdings" value="14" source="as of 10:15 UTC" />
          <StatCard label="At risk (2%)" value="3" source="WARN or BLOCK verdicts" />
        </div>
      </Section>
    </div>
  );
}