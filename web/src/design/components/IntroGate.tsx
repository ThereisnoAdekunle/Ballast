import { Component, lazy, Suspense, type ReactNode, useEffect, useRef } from 'react';

const ThreeExplainer = lazy(() =>
  import('../../components/ThreeExplainer').then((m) => ({ default: m.ThreeExplainer })),
);

class GateBoundary extends Component<{ children: ReactNode; onFail: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch() {
    this.setState({ failed: true });
    this.props.onFail();
  }
  render() {
    if (this.state.failed) return null;
    return this.props.children;
  }
}

/**
 * Entry gate shown before the preloader. Visitors watch the 90s product
 * explainer or skip it; either way onDone fires and boot continues.
 * Skipped entirely for ?record=1 captures and reduced-motion users
 * (who get the preloader directly) — recorded video must start on the product.
 */
export function IntroGate({ onDone }: { onDone: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const firedRef = useRef(false);
  const finish = () => {
    if (firedRef.current) return;
    firedRef.current = true;
    doneRef.current();
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (params.get('record') === '1' || reduced || params.get('gate') === '0') finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  return (
    <div className="fixed inset-0 z-[90] flex flex-col bg-[var(--bg)]">
      <div className="mx-auto flex w-full max-w-[1240px] flex-1 flex-col justify-center gap-4 px-4 py-6 sm:px-6">
        <div className="flex items-center justify-between gap-3">
          <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Ballast — how it works</p>
          <button
            type="button"
            onClick={finish}
            className="lift rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface)] px-3 py-1.5 text-xs font-medium text-[var(--text)]"
          >
            Skip intro
          </button>
        </div>
        <Suspense
          fallback={
            <div className="aspect-video w-full animate-pulse rounded-lg border border-[var(--line)] bg-[var(--surface)]" />
          }
        >
          <GateBoundary onFail={finish}>
            <ThreeExplainer hideRecord onEnd={finish} />
          </GateBoundary>
        </Suspense>
        <p className="text-xs text-[var(--muted)]">Watch the 90-second tour, or skip straight to the product.</p>
      </div>
    </div>
  );
}
