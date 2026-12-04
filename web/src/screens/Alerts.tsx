import { useEffect, useState } from 'react';
import { getRisk } from '../lib/api';
import { shortAddress } from '../lib/format';

interface Rule { id: string; mint: string; thresholdPct: number; createdAt: string }

const KEY = 'tailguard-alerts';

function readRules(): Rule[] {
  try { return JSON.parse(window.localStorage.getItem(KEY) ?? '[]'); } catch { return []; }
}

export function Alerts() {
  const [rules, setRules] = useState<Rule[]>(readRules);
  const [mint, setMint] = useState('');
  const [threshold, setThreshold] = useState('2');
  const [status, setStatus] = useState<Record<string, { exitCostPct: number | null; verdict: string | null; error?: string }>>({});

  useEffect(() => { try { window.localStorage.setItem(KEY, JSON.stringify(rules)); } catch {} }, [rules]);

  useEffect(() => {
    let cancelled = false;
    async function run() {
      const next: Record<string, { exitCostPct: number | null; verdict: string | null; error?: string }> = {};
      await Promise.all(rules.map(async (r) => {
        try {
          const res = await getRisk(r.mint, 1000, r.thresholdPct / 100);
          next[r.id] = { exitCostPct: res.assessment.exitCostPct, verdict: res.assessment.verdict };
        } catch (e) {
          next[r.id] = { exitCostPct: null, verdict: null, error: e instanceof Error ? e.message : String(e) };
        }
      }));
      if (!cancelled) setStatus(next);
    }
    void run();
    return () => { cancelled = true; };
  }, [rules]);

  function add() {
    const m = mint.trim();
    const t = Number(threshold);
    if (!m || !Number.isFinite(t) || t <= 0) return;
    setRules((r) => [...r, { id: crypto.randomUUID(), mint: m, thresholdPct: t, createdAt: new Date().toISOString() }]);
    setMint('');
  }

  function remove(id: string) { setRules((r) => r.filter((x) => x.id !== id)); }

  return (
    <div className="space-y-6">
      <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
        <h1 className="text-base font-medium">Alerts</h1>
        <p className="mt-1 text-sm text-[var(--muted)]">Stored in this browser only. Each alert re-checks the token's exit cost against your threshold.</p>
        <div className="mt-4 flex flex-col gap-3 sm:flex-row sm:items-end">
          <input value={mint} onChange={(e) => setMint(e.target.value)} placeholder="Mint address" className="mono min-h-11 flex-1 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--bg)] px-3 text-sm" />
          <input value={threshold} onChange={(e) => setThreshold(e.target.value)} type="number" min="0.1" step="0.1" className="min-h-11 w-28 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--bg)] px-3 text-sm" />
          <button type="button" onClick={add} className="min-h-11 rounded-[var(--radius-s)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-fg)]">Add alert</button>
        </div>
      </section>
      <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
        <h2 className="text-base font-medium">Active alerts</h2>
        {rules.length === 0 && <p className="mt-2 text-sm text-[var(--muted)]">No alerts yet.</p>}
        <div className="mt-2 divide-y divide-[var(--line)]">
          {rules.map((r) => {
            const s = status[r.id];
            const triggered = s?.exitCostPct != null && s.exitCostPct > r.thresholdPct;
            return (
              <div key={r.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="mono truncate text-sm">{shortAddress(r.mint)}</div>
                  <div className="text-xs text-[var(--muted)]">threshold {r.thresholdPct}%</div>
                </div>
                <div className="flex items-center gap-3">
                  {s?.error && <span className="text-xs text-[var(--block)]">{s.error}</span>}
                  {s && !s.error && (
                    <span className={`text-sm ${triggered ? 'text-[var(--block)]' : 'text-[var(--ok)]'}`}>
                      {s.exitCostPct === null ? 'Unavailable' : `${s.exitCostPct.toFixed(2)}%`} {triggered ? '· TRIGGERED' : '· ok'}
                    </span>
                  )}
                  <button type="button" onClick={() => remove(r.id)} className="text-xs text-[var(--muted)] underline">remove</button>
                </div>
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}