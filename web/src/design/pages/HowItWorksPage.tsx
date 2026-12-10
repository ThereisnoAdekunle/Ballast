import { Component, lazy, Suspense, type ReactNode } from 'react';
import { HowItWorksDiagram } from '../components/HowItWorksDiagram';

const ThreeExplainer = lazy(() =>
  import('../../components/ThreeExplainer').then((m) => ({ default: m.ThreeExplainer })),
);

class ExplainerBoundary extends Component<{ children: ReactNode }, { failed: boolean }> {
state = { failed: false };
static getDerivedStateFromError() {
return { failed: true };
}
componentDidCatch() {
this.setState({ failed: true });
}
render() {
if (this.state.failed) return null;
return this.props.children;
}
}

export function HowItWorksPage() {
  return (
    <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 sm:py-12 flex flex-col gap-6">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text">
          How Ballast works
        </h1>
        <p className="text-sm text-muted">
          Deterministic exit-cost modeling backed by CoinGecko Onchain pool data, Solana RPC
          authorities, and live Jupiter quotes.
        </p>
      </header>

      <Suspense
        fallback={
          <div className="aspect-video w-full animate-pulse rounded-lg bg-surface border border-border" />
        }
      >
        <ExplainerBoundary><ThreeExplainer /></ExplainerBoundary>
      </Suspense>

      <HowItWorksDiagram />
    </main>
  );
}
