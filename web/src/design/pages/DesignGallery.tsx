import { ExitCostCurve } from '../components/ExitCostCurve';
import { SignalsList } from '../components/SignalsList';
import { StatValue } from '../components/StatValue';
import { SwapGuard } from '../components/SwapGuard';
import { VerdictBadge } from '../components/VerdictBadge';

const NOW = new Date().toISOString();

const SAMPLE_CURVE = [
  { sizeUsd: 500, baseImpactPct: 2.3, drop30ImpactPct: 3.3, drop50ImpactPct: 4.5 },
  { sizeUsd: 1000, baseImpactPct: 4.5, drop30ImpactPct: 6.3, drop50ImpactPct: 8.7 },
  { sizeUsd: 2500, baseImpactPct: 10.6, drop30ImpactPct: 14.5, drop50ImpactPct: 19.1 },
  { sizeUsd: 5000, baseImpactPct: 19.2, drop30ImpactPct: 25.3, drop50ImpactPct: 32.2 },
  { sizeUsd: 10000, baseImpactPct: 32.2, drop30ImpactPct: 40.4, drop50ImpactPct: 48.7 },
];

export function DesignGallery() {
  const palette = [
    { name: 'Canvas (--bg)', hex: '#090D12', cls: 'bg-bg' },
    { name: 'Surface (--surface)', hex: '#0F151D', cls: 'bg-surface' },
    { name: 'Elevated', hex: '#151D27', cls: 'bg-surface-elevated' },
    { name: 'Interactive (--accent)', hex: '#22D3EE', cls: 'bg-accent' },
    { name: 'CLEAR (--clear)', hex: '#22C55E', cls: 'bg-clear' },
    { name: 'WARN (--warn)', hex: '#F59E0B', cls: 'bg-warn' },
    { name: 'BLOCK (--block)', hex: '#EF4444', cls: 'bg-block' },
  ];

  return (
    <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-10 flex flex-col gap-10">
      <header className="flex flex-col gap-1.5 border-b border-border pb-6">
        <span className="text-xs font-mono-num text-accent">/design · System specimen</span>
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text">
          Tailguard institutional design system
        </h1>
      </header>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-text">Surfaces, interactive accent &amp; semantic risk palette</h2>
        <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-7 gap-3">
          {palette.map((t) => (
            <div
              key={t.name}
              className="p-3 bg-surface border border-border rounded-lg flex flex-col gap-2"
            >
              <div className={`h-8 w-full border border-border rounded ${t.cls}`} />
              <div className="text-xs font-medium text-text">{t.name}</div>
              <div className="text-[11px] font-mono-num text-muted">{t.hex}</div>
            </div>
          ))}
        </div>
      </section>

      <section className="flex flex-col gap-4">
        <h2 className="text-lg font-semibold text-text">Verdict badges &amp; provenance figures</h2>
        <div className="flex flex-wrap items-center gap-3">
          <VerdictBadge verdict="CLEAR" />
          <VerdictBadge verdict="WARN" />
          <VerdictBadge verdict="BLOCK" />
          <VerdictBadge verdict={null} />
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div className="p-5 bg-surface border border-border rounded-lg">
            <StatValue
              label="Estimated exit cost"
              size="hero"
              metric={{ value: '19.16%', source: 'Model', timestampIso: NOW, isEstimate: true }}
            />
          </div>
          <div className="p-5 bg-surface border border-border rounded-lg">
            <StatValue
              label="Pool liquidity"
              metric={{ value: '$42,180', source: 'CoinGecko', timestampIso: NOW }}
            />
          </div>
          <div className="p-5 bg-surface border border-border rounded-lg">
            <StatValue
              label="Top-10 holder share"
              metric={{ value: null, source: 'Solana RPC', timestampIso: NOW }}
            />
          </div>
        </div>
      </section>

      <ExitCostCurve
        points={SAMPLE_CURVE}
        selectedSizeUsd={5000}
        limitPct={5}
        activeStress="all"
        onStressChange={() => {}}
      />

      <SignalsList
        rows={[
          {
            id: 'liq',
            label: 'Pool liquidity',
            valueText: '$42,180',
            statusText: 'Moderate depth — watch sizing above max safe limit',
            status: 'ok',
            source: 'CoinGecko',
            timestampIso: NOW,
          },
          {
            id: 'freeze',
            label: 'Freeze authority',
            valueText: 'Active',
            statusText: 'Token accounts could be frozen by authority key',
            status: 'caution',
            source: 'Solana RPC',
            timestampIso: NOW,
          },
          {
            id: 'holders',
            label: 'Top-10 holder share',
            valueText: null,
            statusText: 'Unavailable on rate-limited public RPC',
            status: 'unavailable',
            source: 'Solana RPC',
            timestampIso: null,
          },
        ]}
      />

      <div className="flex flex-col gap-4">
        <SwapGuard
          symbol="BONK"
          sizeUsd={1000}
          maxSafeSizeUsd={48421}
          limitPct={5}
          verdict="CLEAR"
          jupiterImpactPct={{ value: 0.34, source: 'Jupiter', timestampIso: NOW }}
          modelVsQuoteMismatch={false}
          routeLabels={['Meteora DLMM']}
          expectedOutUsdc="996.60"
          walletConnected={true}
          onResizeToSafe={() => {}}
          onRequestSign={() => {}}
          onConnectWallet={() => {}}
        />
        <SwapGuard
          symbol="POPCAT"
          sizeUsd={5000}
          maxSafeSizeUsd={4342}
          limitPct={5}
          verdict="WARN"
          jupiterImpactPct={{ value: 5.71, source: 'Jupiter', timestampIso: NOW }}
          modelVsQuoteMismatch={false}
          routeLabels={['Raydium CLMM']}
          expectedOutUsdc="4714.50"
          walletConnected={true}
          onResizeToSafe={() => {}}
          onRequestSign={() => {}}
          onConnectWallet={() => {}}
        />
        <SwapGuard
          symbol="BOME"
          sizeUsd={5000}
          maxSafeSizeUsd={1110}
          limitPct={5}
          verdict="BLOCK"
          jupiterImpactPct={{ value: 19.16, source: 'Jupiter', timestampIso: NOW }}
          modelVsQuoteMismatch={true}
          routeLabels={['Raydium CPMM']}
          expectedOutUsdc="4042.00"
          walletConnected={true}
          onResizeToSafe={() => {}}
          onRequestSign={() => {}}
          onConnectWallet={() => {}}
        />
      </div>
    </main>
  );
}
