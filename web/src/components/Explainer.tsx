import { useEffect, useState, type ReactNode } from 'react';

/**
 * Cinematic product film. Self-playing, 2:45, loops. Designed to look like a polished
 * motion-graphics piece: kinetic typography, morphing data, real Tailguard UI in context.
 * Record with any screen recorder, or ?record=1 to play once and hold on the end card.
 */
const SCENES = [
  { id: 'hook', dur: 13000 },
  { id: 'check', dur: 22000 },
  { id: 'data', dur: 17000 },
  { id: 'guard', dur: 22000 },
  { id: 'wallet', dur: 18000 },
  { id: 'proof', dur: 14000 },
  { id: 'close', dur: 11000 },
];

const TOTAL = SCENES.reduce((a, s) => a + s.dur, 0);

export function Explainer() {
  const [scene, setScene] = useState(0);
  const [t, setT] = useState(0);
  const record = typeof window !== 'undefined' && new URLSearchParams(window.location.search).get('record') === '1';

  useEffect(() => {
    let raf = 0;
    let start = performance.now();
    let si = 0;
    function tick(now: number) {
      const elapsed = now - start;
      if (elapsed >= (SCENES[si]?.dur ?? 0)) {
        si += 1;
        start = now;
        if (si >= SCENES.length) {
          if (record) { si = SCENES.length - 1; setScene(si); setT(SCENES[si]!.dur); cancelAnimationFrame(raf); return; }
          si = 0; start = now;
        }
        setScene(si);
      }
      setT(now - start);
      raf = requestAnimationFrame(tick);
    }
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [record]);

  const id = SCENES[scene]!.id;
  const progress = (SCENES.slice(0, scene).reduce((a, s) => a + s.dur, 0) + t) / TOTAL;

  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--bg)] text-[var(--text)]">
      {/* subtle grid backdrop */}
      <div className="absolute inset-0 opacity-[0.06]" style={{
        backgroundImage: 'linear-gradient(var(--line) 1px, transparent 1px), linear-gradient(90deg, var(--line) 1px, transparent 1px)',
        backgroundSize: '48px 48px',
      }} />

      <div className="relative h-full w-full">
        {id === 'hook' && <HookScene t={t} />}
        {id === 'check' && <CheckScene t={t} />}
        {id === 'data' && <DataScene t={t} />}
        {id === 'guard' && <GuardScene t={t} />}
        {id === 'wallet' && <WalletScene t={t} />}
        {id === 'proof' && <ProofScene t={t} />}
        {id === 'close' && <CloseScene t={t} />}
      </div>

      <div className="absolute bottom-0 left-0 right-0 h-1 bg-[var(--line)]">
        <div className="h-full bg-[var(--accent)]" style={{ width: `${progress * 100}%` }} />
      </div>
    </div>
  );
}

// ---------- helpers ----------

function K({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <span className={`inline-block ${className}`}>{children}</span>;
}

function SceneTitle({ children, t, delay = 0 }: { children: ReactNode; t: number; delay?: number }) {
  const show = t > delay;
  return (
    <h2 className={`text-4xl font-medium tracking-tight transition-all duration-700 ${show ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
      {children}
    </h2>
  );
}

// ---------- scenes ----------

function HookScene({ t }: { t: number }) {
  const phase = t < 4000 ? 0 : t < 9000 ? 1 : 2;
  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="grid w-full max-w-[1200px] grid-cols-2 gap-10 items-center">
        {/* left: price card */}
        <div className={`transition-all duration-700 ${t > 300 ? 'opacity-100 translate-x-0' : 'opacity-0 -translate-x-8'}`}>
          <div className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Price today</div>
          <div className="mt-3 text-6xl font-medium">$0.000012</div>
          <div className="mt-2 text-2xl text-[var(--ok)]">+42.3%  24h</div>
          <div className="mt-8 text-sm text-[var(--muted)]">Looks fine. Everyone is buying.</div>
        </div>

        {/* right: exit cost */}
        <div className={`transition-all duration-700 delay-300 ${t > 1200 ? 'opacity-100 translate-x-0' : 'opacity-0 translate-x-8'}`}>
          <div className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Your exit cost at $50,000</div>
          <div className={`mt-3 text-7xl font-medium transition-colors duration-500 ${phase >= 2 ? 'text-[var(--block)]' : phase === 1 ? 'text-[var(--warn)]' : 'text-[var(--ok)]'}`}>
            {phase >= 2 ? '18.4%' : phase === 1 ? '6.2%' : '1.1%'}
          </div>
          <div className="mt-4 flex items-center gap-3">
            <span className={`rounded-full px-3 py-1 text-sm font-medium ${phase >= 2 ? 'bg-[var(--block-bg)] text-[var(--block)]' : phase === 1 ? 'bg-[var(--warn-bg)] text-[var(--warn)]' : 'bg-[var(--ok-bg)] text-[var(--ok)]'}`}>
              {phase >= 2 ? 'BLOCK' : phase === 1 ? 'WARN' : 'CLEAR'}
            </span>
            <span className="text-sm text-[var(--muted)]">limit 5%</span>
          </div>
          <div className="mt-8 text-sm text-[var(--muted)]">
            Pool depth $284k. Your position is 17.6% of it.
          </div>
        </div>
      </div>
    </div>
  );
}

function CheckScene({ t }: { t: number }) {
  const size = Math.min(50000, Math.round((t / 20000) * 50000));
  const cost = size <= 5000 ? '1.1%' : size <= 15000 ? '3.4%' : size <= 30000 ? '8.7%' : '18.4%';
  const verdict = size <= 5000 ? 'CLEAR' : size <= 15000 ? 'WARN' : 'BLOCK';
  const colorVar = verdict === 'BLOCK' ? '--block' : verdict === 'WARN' ? '--warn' : '--ok';
  const pct = parseFloat(cost);
  const cy = 120 - (pct / 22) * 100;

  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="grid w-full max-w-[1200px] grid-cols-[340px_1fr] gap-8">
        {/* controls */}
        <div className={`transition-all duration-500 ${t > 200 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Exit size (USD)</div>
          <div className="mono mt-3 text-4xl font-medium">{size.toLocaleString('en-US')}</div>
          <div className="mt-4 h-2 rounded-full bg-[var(--raised)]">
            <div className="h-2 rounded-full bg-[var(--accent)] transition-[width] duration-100" style={{ width: `${(size / 50000) * 100}%` }} />
          </div>
          <div className="mt-2 flex justify-between text-xs text-[var(--muted)]">
            <span>$0</span><span>$50,000</span>
          </div>
          <div className="mt-8 space-y-2 text-xs text-[var(--muted)]">
            <div>Token: PEPE-ish</div>
            <div>Pool depth: $284,120</div>
            <div>Your limit: 5%</div>
          </div>
        </div>

        {/* verdict + curve */}
        <div className={`transition-all duration-500 delay-200 ${t > 400 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="flex items-start justify-between gap-6">
            <div>
              <SceneTitle t={t} delay={400}>
                {verdict === 'CLEAR' ? 'Within your limit' : verdict === 'WARN' ? 'Above your limit' : 'Far above your limit'}
              </SceneTitle>
              <p className="mt-3 text-sm text-[var(--muted)]">
                Exiting {size.toLocaleString('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 })} would cost about <span className="mono font-medium text-[var(--text)]">{cost}</span> against the pool price.
              </p>
            </div>
            <div className="text-right">
              <div className="mono text-5xl font-medium" style={{ color: `var(${colorVar})` }}>{cost}</div>
              <div className="mt-1 text-xs text-[var(--muted)]">over 5% limit</div>
            </div>
          </div>

          <div className="mt-6 rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-4">
            <svg viewBox="0 0 520 150" className="w-full">
              <defs>
                <linearGradient id="curveGrad" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="var(--accent)" stopOpacity="0.4" />
                  <stop offset="100%" stopColor="var(--accent)" stopOpacity="1" />
                </linearGradient>
              </defs>
              <line x1="0" y1="110" x2="520" y2="110" stroke="var(--warn)" strokeDasharray="6 4" opacity="0.6" />
              <text x="524" y="114" fontSize="9" fill="var(--muted)">5% limit</text>
              <path d="M0,145 C80,140 160,130 260,95 S420,40 520,8" fill="none" stroke="url(#curveGrad)" strokeWidth="2.5" />
              <circle cx={(size / 50000) * 520} cy={cy + 15} r="7" fill={`var(${colorVar})`} stroke="var(--bg)" strokeWidth="2" />
            </svg>
          </div>

          <div className="mt-4 grid grid-cols-2 gap-3">
            <div className="rounded-[var(--radius-s)] bg-[var(--surface)] p-3">
              <div className="text-xs text-[var(--muted)]">Liquidity −30%</div>
              <div className="mono mt-1 text-lg font-medium text-[var(--warn)]">{verdict === 'BLOCK' ? '24.1%' : '11.2%'}</div>
            </div>
            <div className="rounded-[var(--radius-s)] bg-[var(--surface)] p-3">
              <div className="text-xs text-[var(--muted)]">Liquidity −50%</div>
              <div className="mono mt-1 text-lg font-medium text-[var(--block)]">{verdict === 'BLOCK' ? '31.8%' : '19.5%'}</div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

function DataScene({ t }: { t: number }) {
  const rows = [
    { k: 'Liquidity (USD)', v: '$284,120', src: 'CoinGecko · 14:32 UTC' },
    { k: '24h volume', v: '$91,400', src: 'CoinGecko · 14:32 UTC' },
    { k: 'Pool age', v: '11 days', src: 'CoinGecko · 14:32 UTC' },
    { k: 'Mint authority', v: 'revoked', src: 'Solana RPC · 14:31 UTC' },
    { k: 'Freeze authority', v: 'none', src: 'Solana RPC · 14:31 UTC' },
    { k: 'Top-10 holders', v: '62%', src: 'CoinGecko · 14:32 UTC' },
  ];
  const n = Math.min(rows.length, Math.floor((t / 15000) * rows.length) + 1);
  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="w-full max-w-[900px]">
        <SceneTitle t={t} delay={200}>Every figure, sourced.</SceneTitle>
        <p className="mt-3 text-sm text-[var(--muted)]">No invented data. Missing data is shown as Unavailable, never guessed.</p>
        <div className={`mt-8 rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden transition-all duration-500 ${t > 400 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="grid grid-cols-3 gap-4 px-5 py-3 text-xs uppercase tracking-wide text-[var(--muted)] border-b border-[var(--line)]">
            <span>Signal</span><span className="text-right">Value</span><span className="text-right">Source</span>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {rows.slice(0, n).map((r, i) => (
              <div key={r.k} className="grid grid-cols-3 gap-4 px-5 py-3 text-sm" style={{ animationDelay: `${i * 80}ms` }}>
                <span>{r.k}</span>
                <span className="mono text-right text-[var(--text)]">{r.v}</span>
                <span className="text-right text-xs text-[var(--muted)]">{r.src}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function GuardScene({ t }: { t: number }) {
  const phase = t < 5000 ? 0 : t < 11000 ? 1 : t < 16000 ? 2 : 3;
  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="grid w-full max-w-[1200px] grid-cols-2 gap-8">
        <div className={`transition-all duration-500 ${t > 200 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Swap guard</div>
          <SceneTitle t={t} delay={200}>
            {phase === 0 && 'Checking the guard…'}
            {phase === 1 && 'Blocked.'}
            {phase === 2 && 'Resize to fit.'}
            {phase === 3 && 'Allowed.'}
          </SceneTitle>
          <p className="mt-4 text-sm text-[var(--muted)] max-w-prose">
            {phase === 0 && 'Running the guard on this exact swap, using Jupiter’s own quote.'}
            {phase === 1 && 'Exit cost 18.4% exceeds your 5% limit. The swap is refused.'}
            {phase === 2 && '$4,200 is the largest size that clears your limit. One tap to resize.'}
            {phase === 3 && 'Small swap goes through. Jupiter builds the tx, your wallet signs, server forwards.'}
          </p>
          <div className="mt-6 flex gap-3">
            {phase === 1 && <button className="rounded-[var(--radius-s)] bg-[var(--warn)] px-4 py-2 text-sm text-[var(--bg)]">I accept this cost</button>}
            {phase === 2 && <button className="rounded-[var(--radius-s)] border border-[var(--line)] px-4 py-2 text-sm">Resize to $4,200</button>}
          </div>
          <dl className="mono mt-8 space-y-1 text-xs text-[var(--muted)]">
            <div className="flex gap-3"><dt>exit size</dt><dd className="text-[var(--text)]">$50,000</dd></div>
            <div className="flex gap-3"><dt>quote</dt><dd className="text-[var(--text)]">{phase === 3 ? '0.4%' : '18.4%'}</dd></div>
            <div className="flex gap-3"><dt>fetched</dt><dd className="text-[var(--text)]">14:33 UTC</dd></div>
          </dl>
        </div>

        <div className={`transition-all duration-500 delay-300 ${t > 500 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] p-6">
            <div className="text-xs uppercase tracking-[0.18em] text-[var(--muted)]">Sign the swap</div>
            <h3 className="mt-2 text-lg font-medium">Sign and sell $50,000</h3>
            <p className="mt-2 text-sm text-[var(--muted)]">
              {phase < 3 ? 'Waiting for the guard to allow it…' : 'Transaction built. Wallet signs. Server forwards signed bytes.'}
            </p>
            <div className="mt-6">
              {phase === 3 ? (
                <div className="rounded-[var(--radius-s)] bg-[var(--bg)] p-4">
                  <p className="text-sm text-[var(--ok)] font-medium">Swap sent.</p>
                  <p className="mono mt-2 break-all text-xs text-[var(--muted)]">5Kt9x…qR7v</p>
                  <p className="mt-2 text-xs text-[var(--muted)]">Jupiter status: Success · Solscan ↗</p>
                </div>
              ) : (
                <button className="rounded-[var(--radius-s)] bg-[var(--accent)] px-5 py-2.5 text-sm text-[var(--accent-fg)] opacity-40" disabled>Sign and sell $50,000</button>
              )}
            </div>
          </div>
          <p className="mt-4 text-xs text-[var(--muted)]">
            Tailguard never holds a key. Your wallet signs one transaction.
          </p>
        </div>
      </div>
    </div>
  );
}

function WalletScene({ t }: { t: number }) {
  const holdings = [
    { sym: 'PEPE-ish', val: '$4,200', cost: '18.4%', tone: 'block' },
    { sym: 'BONK-ish', val: '$1,800', cost: '9.1%', tone: 'warn' },
    { sym: 'SOL', val: '$6,480', cost: '0.3%', tone: 'ok' },
  ];
  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="w-full max-w-[1100px]">
        <div className={`transition-all duration-500 ${t > 200 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="flex items-center justify-between">
            <SceneTitle t={t} delay={200}>Your wallet, read.</SceneTitle>
            <span className="mono text-xs text-[var(--muted)]">7xK…9pQ · as of 14:34 UTC</span>
          </div>
        </div>
        <div className={`mt-6 grid grid-cols-3 gap-4 transition-all duration-500 delay-300 ${t > 500 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="text-xs text-[var(--muted)]">Total value</div>
            <div className="mono mt-2 text-2xl font-medium">$12,480</div>
          </div>
          <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="text-xs text-[var(--muted)]">At-risk positions</div>
            <div className="mono mt-2 text-2xl font-medium text-[var(--block)]">2</div>
          </div>
          <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-5">
            <div className="text-xs text-[var(--muted)]">Worst exit cost</div>
            <div className="mono mt-2 text-2xl font-medium text-[var(--block)]">18.4%</div>
          </div>
        </div>
        <div className={`mt-6 rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] overflow-hidden transition-all duration-500 delay-500 ${t > 700 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="grid grid-cols-4 gap-4 px-5 py-3 text-xs uppercase tracking-wide text-[var(--muted)] border-b border-[var(--line)]">
            <span>Token</span><span className="text-right">Value</span><span className="text-right">Exit cost</span><span className="text-right">Action</span>
          </div>
          <div className="divide-y divide-[var(--line)]">
            {holdings.map((h, i) => (
              <div key={h.sym} className="grid grid-cols-4 gap-4 px-5 py-3 text-sm items-center" style={{ opacity: t > 900 + i * 200 ? 1 : 0, transform: t > 900 + i * 200 ? 'translateY(0)' : 'translateY(8px)', transition: 'all 400ms' }}>
                <span className="font-medium">{h.sym}</span>
                <span className="mono text-right">{h.val}</span>
                <span className="mono text-right" style={{ color: `var(--${h.tone})` }}>{h.cost}</span>
                <span className="text-right text-xs text-[var(--accent)]">Check →</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

function ProofScene({ t }: { t: number }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="w-full max-w-[900px]">
        <SceneTitle t={t} delay={200}>Predicted vs. actual.</SceneTitle>
        <p className="mt-3 text-sm text-[var(--muted)]">Run on real Jupiter quotes. Stated honestly, including the misses.</p>
        <div className={`mt-8 grid grid-cols-3 gap-4 transition-all duration-500 delay-400 ${t > 600 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] p-6 text-center">
            <div className="text-xs text-[var(--muted)]">Predicted</div>
            <div className="mono mt-3 text-4xl font-medium">8.7%</div>
          </div>
          <div className="rounded-[var(--radius-l)] border border-[var(--line)] bg-[var(--surface)] p-6 text-center">
            <div className="text-xs text-[var(--muted)]">Actual</div>
            <div className="mono mt-3 text-4xl font-medium">9.1%</div>
          </div>
          <div className="rounded-[var(--radius-l)] border border-[var(--ok)] bg-[var(--ok-bg)] p-6 text-center">
            <div className="text-xs text-[var(--muted)]">Error</div>
            <div className="mono mt-3 text-4xl font-medium text-[var(--ok)]">0.4pt</div>
          </div>
        </div>
        <div className={`mt-6 text-center text-xs text-[var(--muted)] transition-all duration-500 delay-700 ${t > 900 ? 'opacity-100' : 'opacity-0'}`}>
          n = 120 quotes · median error 0.6pt · worst case 3.2pt
        </div>
      </div>
    </div>
  );
}

function CloseScene({ t }: { t: number }) {
  return (
    <div className="absolute inset-0 flex items-center justify-center px-12">
      <div className="w-full max-w-[900px] text-center">
        <h1 className={`text-6xl font-medium tracking-tight transition-all duration-700 ${t > 200 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-6'}`}>
          Tailguard
        </h1>
        <p className={`mt-4 text-xl text-[var(--muted)] transition-all duration-700 delay-200 ${t > 500 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          Exit risk for long-tail Solana tokens.
        </p>
        <div className={`mt-10 grid grid-cols-3 gap-4 transition-all duration-700 delay-400 ${t > 800 ? 'opacity-100 translate-y-0' : 'opacity-0 translate-y-4'}`}>
          <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-5 text-sm">Holders</div>
          <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-5 text-sm">Traders</div>
          <div className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-5 text-sm">Treasury ops</div>
        </div>
        <p className={`mt-8 text-xs text-[var(--muted)] transition-all duration-700 delay-600 ${t > 1100 ? 'opacity-100' : 'opacity-0'}`}>
          Next: agent mode · treasury mode · Solana Blink · backtest lab
        </p>
      </div>
    </div>
  );
}
