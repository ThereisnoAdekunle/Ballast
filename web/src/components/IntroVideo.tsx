import { lazy, Suspense, useEffect, useRef, useState } from 'react';

const Explainer = lazy(() => import('./Explainer').then((m) => ({ default: m.Explainer })));

export function IntroVideo() {
  const [videoSrc, setVideoSrc] = useState<string | null | undefined>(undefined);
  const videoRef = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      for (const name of ['tailguard-intro.mp4', 'tailguard-intro.webm']) {
        try {
          const r = await fetch(`/demo/${name}`, { method: 'HEAD' });
          const ct = r.headers.get('content-type') || '';
if (r.ok && ct.startsWith('video/')) { if (!cancelled) setVideoSrc(`/demo/${name}`); return; }
        } catch {}
      }
      if (!cancelled) setVideoSrc(null);
    })();
    return () => { cancelled = true; };
  }, []);

  if (videoSrc === undefined) {
    return <div className="aspect-video w-full animate-pulse rounded-[var(--radius-l)] bg-[var(--raised)]" />;
  }

  if (videoSrc) {
    return (
      <div className="relative overflow-hidden rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)]">
        <video
          ref={videoRef}
          src={videoSrc}
          poster="/demo/poster.jpg"
          autoPlay
          muted
          loop
          playsInline
          controls
          className="aspect-video w-full"
        />
      </div>
    );
  }

  return (
    <Suspense fallback={<div className="aspect-video w-full animate-pulse rounded-[var(--radius-l)] bg-[var(--raised)]" />}>
      <Explainer />
    </Suspense>
  );
}