const STEPS = [
  {
    title: 'Read the pool, not the price',
    body: 'A token price says nothing about whether you can sell. Tailguard reads the token’s primary pool from CoinGecko Onchain: its USD reserve (the depth you are selling into), its age, its 24h turnover, and its holder concentration. Each figure keeps the timestamp of the response that produced it.',
    source: 'CoinGecko Onchain',
  },
  {
    title: 'Read the contract’s authorities',
    body: 'A live mint authority can print more supply; a live freeze authority can stop you from moving your tokens at all. Both are read straight from the mint account, then the largest token accounts are read to see how much supply sits in a handful of addresses.',
    source: 'Solana RPC',
  },
  {
    title: 'Price the exit you would actually make',
    body: 'Exit cost grows with size and explodes as your position approaches pool depth. Tailguard fits a power law — cost = coefficient × (size ÷ depth) ^ exponent — to real Jupiter swap quotes, and refuses to give a verdict until that fit exists. The curve on the Check screen is drawn from the same parameters as the verdict, so the two cannot disagree.',
    source: 'Jupiter + fitted model',
  },
  {
    title: 'Say it in one word',
    body: 'Within your limit is CLEAR. Up to twice your limit is WARN. Beyond that is BLOCK. If the model is not calibrated or the pool depth is missing, the verdict is UNAVAILABLE, because a guess dressed as a number is worse than no answer.',
    source: 'Tailguard',
  },
];

const LIMITS = [
  'Estimates, not guarantees. The model is fitted to quotes at the sizes it sampled; a market that gaps will cost more than the curve predicts.',
  'Pool depth can leave. The stress panel reprices the same exit against a pool that has lost 30% or 50% of its liquidity, because long-tail depth tends to vanish exactly when you need it.',
  'Top-10 holder share can include pool vaults, so it reads high for healthy tokens. The signal says so rather than pretending otherwise.',
  'The wallet view covers SPL tokens. Native SOL is not counted, and a total is withheld entirely if any holding is unpriceable.',
];

export function HowItWorks() {
  return (
    <div className="mx-auto max-w-[760px] space-y-6">
      <section>
        <h1 className="text-xl font-medium tracking-tight">How Tailguard decides</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Four steps, each one tied to a source you can check. Nothing here is a black box, and
          nothing is filled in when the data is missing.
        </p>
      </section>

      <ol className="space-y-3">
        {STEPS.map((step, index) => (
          <li
            key={step.title}
            className="lift reveal in rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6"
          >
            <div className="flex items-baseline gap-3">
              <span className="mono text-sm text-[var(--accent)]">{String(index + 1).padStart(2, '0')}</span>
              <h2 className="text-base font-medium">{step.title}</h2>
            </div>
            <p className="mt-2 text-sm leading-relaxed text-[var(--muted)]">{step.body}</p>
            <div className="mt-3 text-xs uppercase tracking-wide text-[var(--muted)]">
              Source · {step.source}
            </div>
          </li>
        ))}
      </ol>

      <section className="rounded-[var(--radius-m)] border border-[var(--warn)] bg-[var(--warn-bg)] p-6">
        <h2 className="text-base font-medium">What it will not tell you</h2>
        <ul className="mt-2 list-disc space-y-2 pl-6 text-sm text-[var(--muted)]">
          {LIMITS.map((limit) => (
            <li key={limit}>{limit}</li>
          ))}
        </ul>
      </section>

      <section className="lift reveal in rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
        <h2 className="text-base font-medium">Data sources</h2>
        <dl className="mt-2 grid gap-3 text-sm sm:grid-cols-3">
          <div>
            <dt className="font-medium">CoinGecko Onchain</dt>
            <dd className="text-[var(--muted)]">Pool depth, price, volume, pool age, supply, holders.</dd>
          </div>
          <div>
            <dt className="font-medium">Solana RPC</dt>
            <dd className="text-[var(--muted)]">Mint and freeze authorities, largest token accounts, wallet balances.</dd>
          </div>
          <div>
            <dt className="font-medium">Jupiter</dt>
            <dd className="text-[var(--muted)]">Swap quotes used to fit the exit-cost model, and the execution path.</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}