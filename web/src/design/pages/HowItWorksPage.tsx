import { HowItWorksDiagram } from '../components/HowItWorksDiagram';

export function HowItWorksPage() {
  return (
    <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text">
          How Tailguard works
        </h1>
        <p className="text-sm text-muted">
          Deterministic exit-cost modeling backed by CoinGecko Onchain pool data, Solana RPC
          authorities, and live Jupiter quotes.
        </p>
      </header>

      <HowItWorksDiagram />
    </main>
  );
}
