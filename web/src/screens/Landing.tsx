import { useEffect, useRef, useState } from 'react';
import { IntroVideo } from '../components/IntroVideo';

const FEATURES = [
 { title: 'Exit cost, not just price', body: 'A fitted model turns pool depth into the real cost of leaving at your size.' },
 { title: 'Stress the pool', body: 'The same exit priced against a pool that lost 30% or 50% of its depth.' },
 { title: 'Guard every swap', body: 'A real Jupiter quote must agree with the model, or the swap is blocked or confirmed.' },
];

const FAQS = [
 { q: 'Does Tailguard hold my tokens?', a: 'No. It never sees your key. Your wallet signs one transaction and this page forwards the signed bytes.' },
 { q: 'What if the data is missing?', a: 'It is shown as unavailable, never as zero, and the swap is blocked until the model can measure it.' },
];

export function Landing() {
 const [ready, setReady] = useState(false);
  const pathRef = useRef<SVGPathElement>(null);
 const markerRef = useRef<SVGCircleElement>(null);
 const heroRef = useRef<HTMLElement>(null);

 useEffect(() => {
  const timer = window.setTimeout(() => setReady(true), 40);
  return () => window.clearTimeout(timer);
 }, []);

 // Signature motion: marker travels the curve as the hero scrolls into view.
 useEffect(() => {
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  const path = pathRef.current;
  const marker = markerRef.current;
  const hero = heroRef.current;
  if (!path || !marker || !hero) return;

  const total = path.getTotalLength();
  // draw-in
  path.style.strokeDasharray = `${total}`;
  path.style.strokeDashoffset = `${total}`;
  requestAnimationFrame(() => {
   path.style.transition = 'stroke-dashoffset 640ms cubic-bezier(0.16, 1, 0.3, 1)';
   path.style.strokeDashoffset = '0';
  });

  let raf = 0;
  function update() {
   const rect = hero!.getBoundingClientRect();
   const vh = window.innerHeight;
   const start = vh * 0.8;
   const end = -rect.height * 0.3;
   const p = Math.max(0, Math.min(1, (start - rect.top) / (start - end)));
   const pt = path!.getPointAtLength(p * total);
   marker!.setAttribute('cx', String(pt.x));
   marker!.setAttribute('cy', String(pt.y));
   marker!.style.opacity = p > 0.02 ? '1' : '0';
  }
  function onScroll() {
   cancelAnimationFrame(raf);
   raf = requestAnimationFrame(update);
  }
  update();
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('resize', onScroll);
  return () => {
   window.removeEventListener('scroll', onScroll);
   window.removeEventListener('resize', onScroll);
   cancelAnimationFrame(raf);
  };
 }, []);

 return (
  <div className="space-y-16">
   <section ref={heroRef} className="relative overflow-hidden rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] px-6 py-10 sm:px-10 sm:py-14">
    {/* Signature curve, full-bleed behind content */}
    <svg
     viewBox="0 0 1200 320"
     preserveAspectRatio="none"
     className="pointer-events-none absolute inset-0 h-full w-full opacity-40"
     aria-hidden="true"
    >
     <path
      ref={pathRef}
      d="M0,290 C200,280 400,260 600,190 S900,60 1200,30"
      fill="none"
      stroke="var(--accent)"
      strokeWidth="2"
      strokeLinecap="round"
     />
     <circle ref={markerRef} r="7" fill="var(--accent)" stroke="var(--bg)" strokeWidth="2" opacity="0" />
    </svg>

    <div className={`relative transition-all duration-[var(--dur-slow)] ${ready ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
     <IntroVideo />
    </div>
    <div className="relative mt-8 max-w-3xl">
     <p className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Exit risk for long-tail Solana tokens</p>
     <h1
      className="hero-title mt-3 text-4xl font-medium sm:text-5xl md:text-6xl"
      style={{ fontWeight: 600 }}
                 >
      Price the exit before you take it.
     </h1>
     <p className="mt-4 text-lg text-[var(--muted)]">
      Tailguard prices the real cost of exiting a long-tail Solana token at your size, stress-tests the pool, and guards every swap with a live Jupiter quote.
     </p>
     <p className="mt-2 mono text-sm text-[var(--muted)]">
      Example: a $50,000 exit in a $400,000 pool costs 18.4%.
     </p>
     <div className="mt-6 flex flex-wrap gap-3">
      <a href="#/check" className="lift inline-flex min-h-11 items-center rounded-[var(--radius-s)] bg-[var(--accent)] px-6 py-3 text-sm font-medium text-[var(--accent-fg)]">
       Check a token
      </a>
      <a href="#/wallet" className="lift inline-flex min-h-11 items-center rounded-[var(--radius-s)] border border-[var(--line)] px-6 py-3 text-sm font-medium">
       Open my wallet
      </a>
     </div>
    </div>
   </section>

   <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
    {FEATURES.map((feature, i) => (
     <article
      key={feature.title}
      className={`lift reveal ${ready ? 'in' : ''} rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6`}
      style={{ transitionDelay: `${120 + i * 70}ms` }}
     >
      <h3 className="text-base font-medium">{feature.title}</h3>
      <p className="mt-2 text-sm text-[var(--muted)]">{feature.body}</p>
     </article>
    ))}
   </section>

   <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
    <h2 className="text-base font-medium">Questions, answered</h2>
    <dl className="mt-4 space-y-4">
     {FAQS.map((faq) => (
      <div key={faq.q}>
       <dt className="text-sm font-medium">{faq.q}</dt>
       <dd className="mt-1 text-sm text-[var(--muted)]">{faq.a}</dd>
      </div>
     ))}
    </dl>
    <a href="#/how" className="mt-4 inline-block text-sm text-[var(--accent)] underline underline-offset-2">
     How it works →
    </a>
   </section>
  </div>
 );
}
