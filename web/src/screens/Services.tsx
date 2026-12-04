import { useState } from 'react';

type Service = {
 title: string;
 status: 'shipped' | 'planned';
 body: string;
 source: string;
};

const SHIPPED: Service[] = [
 { title: 'Exit-cost check', status: 'shipped', body: 'Verdict, curve, stress cases and signals for one mint at your size.', source: 'CoinGecko · Solana RPC · model' },
 { title: 'Swap guard', status: 'shipped', body: 'Blocks or confirms a real Jupiter swap using its own quote.', source: 'Jupiter V2' },
 { title: 'Wallet connect', status: 'shipped', body: 'Wallet Standard discovery and signing without a key leaving the wallet.', source: 'Wallet Standard' },
 { title: 'Overview + Holdings', status: 'shipped', body: 'Portfolio exit cost, at-risk count, and a Check button per holding.', source: 'Solana RPC · CoinGecko' },
];

const NEXT: Service[] = [
 { title: 'Alerts', status: 'planned', body: 'Liquidity drop, freeze authority re-enabled, holding above limit. Polled on page load.', source: 'CoinGecko · Solana RPC' },
 { title: 'History', status: 'planned', body: 'Checks, blocked swaps and swaps per wallet, local first.', source: 'browser storage' },
];

const ROADMAP: Service[] = [
 { title: 'Portfolio report', status: 'planned', body: 'Export holdings, exit costs and verdicts to CSV/PDF.', source: 'client-side' },
 { title: 'Watchlists', status: 'planned', body: 'Saved mints with last verdict and a re-check shortcut.', source: 'browser storage' },
 { title: 'Agent mode', status: 'planned', body: 'Policy-driven trade checks with a signed decision log.', source: 'CoinGecko MCP · core/' },
 { title: 'Solana Blink', status: 'planned', body: 'One-link risk check shareable in any Solana client.', source: 'Actions' },
 { title: 'Treasury mode', status: 'planned', body: 'Multi-wallet limits, shared thresholds and an audit trail.', source: 'core/ · storage' },
 { title: 'Backtest lab', status: 'planned', body: 'Run the fit on your own token set and compare error.', source: 'Jupiter quotes' },
];

function Card({ service }: { service: Service }) {
 return (
  <article className="lift reveal in rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
   <div className="flex items-center justify-between gap-2">
    <h2 className="text-base font-medium">{service.title}</h2>
    <span
     className={`rounded-full px-2 py-0.5 text-xs font-medium ${
      service.status === 'shipped'
       ? 'bg-[var(--ok-bg)] text-[var(--ok)]'
       : 'bg-[var(--raised)] text-[var(--muted)]'
     }`}
    >
     {service.status === 'shipped' ? 'Shipped' : 'Planned'}
    </span>
   </div>
   <p className="mt-2 text-sm text-[var(--muted)]">{service.body}</p>
   <p className="mono mt-3 text-xs text-[var(--muted)]">{service.source}</p>
  </article>
 );
}

export function Services() {
 const [showRoadmap, setShowRoadmap] = useState(false);
 return (
  <div className="space-y-6">
   <section className="rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] p-6">
    <h1 className="text-2xl font-medium tracking-tight">Services inside Tailguard</h1>
    <p className="mt-2 max-w-prose text-sm text-[var(--muted)]">
     Shipped items are live in this build. The next two are in progress; the rest follow the
     cut order in ROADMAP.md.
    </p>
   </section>
   <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {SHIPPED.map((service) => (
     <Card key={service.title} service={service} />
    ))}
    {NEXT.map((service) => (
     <Card key={service.title} service={service} />
    ))}
   </div>
   {showRoadmap && (
    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
     {ROADMAP.map((service) => (
      <Card key={service.title} service={service} />
     ))}
    </div>
   )}
   <button
    type="button"
    onClick={() => setShowRoadmap((v) => !v)}
    className="text-sm text-[var(--accent)] underline underline-offset-2"
   >
    {showRoadmap ? 'Hide roadmap' : 'See full roadmap'}
   </button>
  </div>
 );
}
