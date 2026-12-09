export function HowItWorksDiagram() {
  const steps = [
    {
      step: '01',
      title: 'Read market and chain state',
      source: 'CoinGecko · Solana RPC',
      detail: 'Pool liquidity, 24h volume, pool age, mint/freeze authority, top-10 holder share.',
    },
    {
      step: '02',
      title: 'Model exit and stress cases',
      source: 'Pure TypeScript engine',
      detail: 'Estimates exit cost at your USD size under current, -30%, and -50% liquidity.',
    },
    {
      step: '03',
      title: 'Guard swap execution',
      source: 'Jupiter quote · Wallet',
      detail:
        'Compares live quote impact to model; blocks >2x limit and requires explicit confirm on WARN.',
    },
  ];

  const sources = [
    {
      name: 'CoinGecko Onchain API',
      fields: 'Price USD, pool reserve USD, 24h volume, pool creation age',
      fallback: 'Renders Unavailable if pool is unindexed or key is omitted.',
    },
    {
      name: 'Solana RPC',
      fields: 'Mint & freeze authority, decimals, supply, top-10 holder share, SPL balances',
      fallback: 'Renders Unavailable on rate-limited or missing accounts.',
    },
    {
      name: 'Jupiter Swap API',
      fields: 'Live quote output, priceImpactPct, route labels, unsigned swap transaction',
      fallback: 'Flags model-vs-quote divergence when quote impact differs.',
    },
  ];

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {steps.map((s) => (
          <div
            key={s.step}
            className="p-6 bg-surface border border-border rounded-lg flex flex-col gap-2.5"
          >
            <span className="text-xs font-mono-num font-semibold text-accent">{s.step}</span>
            <h3 className="text-base font-semibold text-text">{s.title}</h3>
            <p className="text-sm text-muted flex-1">{s.detail}</p>
            <span className="text-xs font-mono-num text-text-quiet pt-3 border-t border-border">
              {s.source}
            </span>
          </div>
        ))}
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {sources.map((src) => (
          <div
            key={src.name}
            className="p-5 bg-surface border border-border rounded-lg flex flex-col gap-2"
          >
            <h3 className="text-sm font-semibold text-text">{src.name}</h3>
            <p className="text-xs text-muted">{src.fields}</p>
            <p className="text-xs text-text-quiet font-mono-num">{src.fallback}</p>
          </div>
        ))}
      </div>

      <details className="p-5 bg-surface border border-border rounded-lg" open>
        <summary className="text-sm font-semibold text-text cursor-pointer select-none">
          Verdict rules, slippage formula, and non-custodial guarantee
        </summary>
        <div className="mt-4 grid grid-cols-1 md:grid-cols-2 gap-4 text-sm text-muted">
          <div className="flex flex-col gap-2">
            <p>
              Constant-product estimate: <code className="font-mono-num text-text">impact = S / (R / 2 + S)</code>,
              where <code className="font-mono-num text-text">S</code> is USD exit size and{' '}
              <code className="font-mono-num text-text">R</code> is pool reserve USD. Stress cases
              scale <code className="font-mono-num text-text">R</code> by 0.7 (-30%) and 0.5 (-50%).
            </p>
            <p>
              <span className="text-clear font-mono-num font-medium">CLEAR</span>: cost &le; limit (2%, 5%, or 10%).{' '}
              <span className="text-warn font-mono-num font-medium">WARN</span>: above limit up to 2x limit (or active freeze authority).{' '}
              <span className="text-block font-mono-num font-medium">BLOCK</span>: above 2x limit or zero exit liquidity.
            </p>
          </div>
          <div className="flex flex-col gap-2">
            <p>
              Missing inputs from CoinGecko, Solana RPC, or Jupiter are never guessed and render
              explicitly as <span className="text-text font-mono-num">Unavailable</span>.
            </p>
            <p>
              Non-custodial: wallet reads use public SPL balance RPC calls only, and every swap
              transaction must be approved in your wallet. Informational tooling only. Not
              financial advice.
            </p>
          </div>
        </div>
      </details>
    </div>
  );
}
