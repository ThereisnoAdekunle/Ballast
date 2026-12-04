import { useEffect } from 'react';

/**
 * Smooth scroll via Lenis. Lazy-loaded so the app still works if the dependency
 * is not installed yet (falls back to native scroll). Respects prefers-reduced-motion.
 */
export function useLenis() {
  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let instance: { destroy: () => void } | null = null;
    let cancelled = false;
    (async () => {
      try {
        const mod = await import('lenis');
        const Lenis = (mod as { default: new (opts: { duration?: number }) => { destroy: () => void; raf: (t: number) => void } }).default;
        if (cancelled) return;
        const lenis = new Lenis({ duration: 1.1 });
        instance = lenis;
        function raf(time: number) {
          lenis.raf(time);
          requestAnimationFrame(raf);
        }
        requestAnimationFrame(raf);
      } catch {
        // Lenis not installed or failed to load — native scroll remains.
      }
    })();
    return () => {
      cancelled = true;
      instance?.destroy();
    };
  }, []);
}
