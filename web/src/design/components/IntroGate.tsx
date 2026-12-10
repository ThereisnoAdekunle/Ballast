import { useEffect, useRef } from 'react';

/**
 * Entry gate shown before the preloader. Visitors watch the 118s product
 * explainer video or skip it; either way onDone fires and boot continues.
 * Skipped only for ?record=1 captures and ?gate=0 — recorded video must
 * start on the product.
 */
export function IntroGate({ onDone }: { onDone: () => void }) {
  const doneRef = useRef(onDone);
  doneRef.current = onDone;
  const firedRef = useRef(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const finish = () => {
    if (firedRef.current) return;
    firedRef.current = true;
    doneRef.current();
  };

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get('record') === '1' || params.get('gate') === '0') finish();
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
        <video
          ref={videoRef}
          src="/ballast-intro.mp4"
          autoPlay
          muted
          playsInline
          onEnded={finish}
          className="w-full rounded-lg border border-[var(--line)] bg-[var(--surface)]"
          style={{ maxHeight: '70vh', objectFit: 'contain' }}
        />
        <p className="text-xs text-[var(--muted)]">Watch the 2-minute tour, or skip straight to the product.</p>
      </div>
    </div>
  );
}
