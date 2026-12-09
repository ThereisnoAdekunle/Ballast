import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import type { CurveResponse, GuardResponse, Health } from '../lib/api';
import { getCurve, getGuard } from '../lib/api';
import { utcDateTime, utcTime } from '../lib/format';
import { ExitCurve } from '../components/ExitCurve';
import { LimitSegment } from '../components/LimitSegment';
import { SignalRow } from '../components/SignalRow';
import { SizeSlider } from '../components/SizeSlider';
import { StatePanel } from '../components/StatePanel';
import { SwapGuard } from '../components/SwapGuard';
import { SwapPanel } from '../components/SwapPanel';
import { VerdictCard } from '../components/VerdictCard';
import type { ConnectedWallet } from '../lib/wallet';

const DEBOUNCE_MS = 280;

export function Check({
 health,
 defaultLimitPct,
 stressDropPct,
 wallet,
 onRequestConnect,
}: {
 health: Health | null;
 defaultLimitPct: number;
 stressDropPct: number;
 wallet: ConnectedWallet | null;
 onRequestConnect: () => void;
}) {
  const [mint, setMint] = useState('');
  const [submittedMint, setSubmittedMint] = useState('');
  const [sizeUsd, setSizeUsd] = useState(5_000);

 // Prefill from query params (e.g. #/check?mint=...&size=...) so holdings rows
 // can deep-link into a guarded swap without re-entering the mint.
 useEffect(() => {
   const hash = window.location.hash;
   const qIndex = hash.indexOf('?');
   if (qIndex < 0) return;
   const params = new URLSearchParams(hash.slice(qIndex + 1));
   const m = params.get('mint');
   const s = params.get('size');
   if (m) { setMint(m); setSubmittedMint(m); }
   if (s) { const n = Number(s); if (Number.isFinite(n) && n > 0) setSizeUsd(n); }
 }, []);
  const [limitPct, setLimitPct] = useState(defaultLimitPct);
const [confirmed, setConfirmed] = useState(false);
  const [data, setData] = useState<GuardResponse | null>(null);
const [curve, setCurve] = useState<CurveResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const abortRef = useRef<AbortController | null>(null);
  const [reloadToken, setReloadToken] = useState(0);

  useEffect(() => {
    if (!submittedMint) return;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setBusy(true);
    setError(null);

    const timer = window.setTimeout(() => {
      getGuard(submittedMint, sizeUsd, limitPct, confirmed, controller.signal)
        .then((response) => {
          setData(response);
getCurve(submittedMint, limitPct, controller.signal)
.then((curveResponse) => setCurve(curveResponse))
.catch(() => setCurve(null));
          setBusy(false);
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setError(cause instanceof Error ? cause.message : String(cause));
          setBusy(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
  }, [submittedMint, sizeUsd, limitPct, confirmed, reloadToken]);

  /** Any change to the swap re-asks the guard, so a confirmation never carries to a new size. */
function changeSize(next: number) {
 setConfirmed(false);
 setSizeUsd(Math.round(next));
}

function changeLimit(next: number) {
 setConfirmed(false);
 setLimitPct(next);
}

function submit(event: FormEvent) {
    event.preventDefault();
    const value = mint.trim();
 setConfirmed(false);
    if (!value) return;
    if (value === submittedMint) {
      setReloadToken((token) => token + 1);
    } else {
      setData(null);
      setSubmittedMint(value);
    }
  }

  function openSample(sampleMint: string) {
    setMint(sampleMint);
 setConfirmed(false);
    setData(null);
    setSubmittedMint(sampleMint);
  }

  const assessment = data?.assessment ?? null;
const guard = data?.guard ?? null;
const quote = data?.quote ?? null;
  const snapshot = data?.snapshot ?? null;
  const demo = data?.demo ?? null;

  return (
    <div className="grid gap-6 lg:grid-cols-[360px_minmax(0,1fr)]">
      <div className="order-2 lg:order-1">
        <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6 lg:sticky lg:top-6">
          <h1 className="text-base font-medium">Check a token before you exit</h1>
          <p className="mt-1 text-sm text-[var(--muted)]">
            Paste a Solana mint. Tailguard reads its pool depth from CoinGecko and its authorities
            from Solana, then estimates what selling your size would actually cost.
          </p>

          <form className="mt-4 space-y-4" onSubmit={submit}>
            <div>
              <label htmlFor="mint" className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                Token mint
              </label>
              <input
                id="mint"
                value={mint}
                onChange={(event) => setMint(event.target.value)}
                placeholder="Solana token mint address"
                autoComplete="off"
                spellCheck={false}
                className="mono mt-1 min-h-11 w-full rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--bg)] px-3 text-sm"
              />
            </div>

            <SizeSlider
              value={sizeUsd}
              liquidityUsd={snapshot?.liquidityUsd.value ?? null}
              onChange={changeSize}
              disabled={!submittedMint}
            />

            <LimitSegment value={limitPct} onChange={changeLimit} />

            <button
              type="submit"
              disabled={busy || mint.trim().length < 32}
              className="min-h-11 w-full rounded-[var(--radius-s)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-fg)] disabled:opacity-50"
            >
              {busy ? 'Checking…' : assessment ? 'Check again' : 'Check exit cost'}
            </button>
          </form>

          {health?.mode === 'demo' && health.samples.length > 0 && (
            <div className="mt-6 border-t border-[var(--line)] pt-4">
              <div className="text-xs font-medium uppercase tracking-wide text-[var(--muted)]">
                Recorded samples
              </div>
              <div className="mt-2 flex flex-wrap gap-2">
                {health.samples.map((sample) => (
                  <button
                    key={sample.mint}
                    type="button"
                    onClick={() => openSample(sample.mint)}
                    className="min-h-11 rounded-[var(--radius-s)] border border-[var(--line)] px-3 text-xs"
                  >
                    {sample.symbol ?? sample.mint.slice(0, 6)}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-xs text-[var(--muted)]">
                Samples are recorded responses, not live prices. Each one is labelled with its
                recording time.
              </p>
            </div>
          )}
        </section>
      </div>

      <div className="order-1 space-y-6 lg:order-2">
        {!submittedMint && !assessment && (
          <StatePanel
            variant="empty"
            title="No token checked yet"
            detail="Enter a mint address, or open a recorded sample if demo mode is on. The verdict, the exit-cost curve and every signal will appear here."
          />
        )}

        {busy && !assessment && <StatePanel variant="loading" title="Loading" />}

        {error && (
          <StatePanel
            variant="error"
            title="That check did not complete"
            detail={error}
            onRetry={() => setReloadToken((token) => token + 1)}
          />
        )}

        {assessment && snapshot && guard && quote && (
          <>
            <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h2 className="text-lg font-medium">
                    {snapshot.symbol.value ?? 'Unknown token'}
                    {snapshot.name.value && (
                      <span className="ml-2 text-sm font-normal text-[var(--muted)]">
                        {snapshot.name.value}
                      </span>
                    )}
                  </h2>
                  <div className="mono mt-1 text-xs text-[var(--muted)]">{snapshot.mint}</div>
                </div>
                <div className="text-right text-xs text-[var(--muted)]">
                  snapshot {utcDateTime(snapshot.asOf)}
                  {demo && (
                    <div>
                      recorded {utcDateTime(demo.recordedAt)} · demo
                    </div>
                  )}
                </div>
              </div>
            </section>

            <VerdictCard
              result={assessment}
              onResize={changeSize}
            />

            <SwapGuard
 guard={guard}
 quote={quote}
 confirmed={confirmed}
 busy={busy}
 onConfirm={() => setConfirmed(true)}
 onResize={changeSize}
/>

{guard.action === 'allow' && (
 <SwapPanel
  mint={submittedMint}
  mintSymbol={snapshot.symbol.value}
  sizeUsd={sizeUsd}
  limitPct={limitPct}
  confirmed={confirmed}
  wallet={wallet}
  demo={health?.mode === 'demo'}
  onConnect={onRequestConnect}
 />
)}

{assessment.model ? (
              <ExitCurve
                params={{ coefficient: assessment.model.coefficient, exponent: assessment.model.exponent }}
                liquidityUsd={snapshot.liquidityUsd.value ?? 0}
                sizeUsd={assessment.sizeUsd}
                limitPct={assessment.limitPct}
              />
            ) : (
              <StatePanel
                variant="unavailable"
                title="No exit-cost curve"
                detail="The model has not been calibrated against live quotes, so there is no curve to draw and no verdict to give."
              />
            )}

            <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <h2 className="text-base font-medium">Signals</h2>
                <span className="text-xs text-[var(--muted)]">
                  as of {utcTime(assessment.asOf)}
                </span>
              </div>
              <div className="mt-2">
                {assessment.signals.map((signal) => (
                  <SignalRow key={signal.key} signal={signal} />
                ))}
              </div>
            </section>

            {assessment.model?.note && (
              <p className="px-1 text-xs text-[var(--muted)]">
                Model: {assessment.model.name}. {assessment.model.note}
              </p>
            )}

            {assessment.stress.length > 0 && (
              <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
                <h2 className="text-base font-medium">If liquidity leaves</h2>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  The same exit, priced against a thinner pool. Long-tail depth can leave quickly;
                  this is what the same size would cost afterwards.
                </p>
                <div className="mt-3 grid gap-2 sm:grid-cols-2">
                  {assessment.stress.map((point) => (
                    <div
 key={point.dropPct}
 className={`rounded-[var(--radius-s)] bg-[var(--bg)] p-3 ${
 point.dropPct === stressDropPct ? 'outline outline-1 outline-[var(--accent)]' : ''
 }`}
>
                      <div className="text-xs uppercase tracking-wide text-[var(--muted)]">
                        Liquidity −{Math.round(point.dropPct * 100)}%
                      </div>
                      <div className="mono mt-1 text-lg font-medium">{point.exitCostPct.toFixed(2)}%</div>
                      <div className="text-xs text-[var(--muted)]">
 verdict {point.verdict}
 {point.dropPct === stressDropPct && (
 <span className="ml-1 text-[var(--accent)]">· your scenario</span>
 )}
 </div>
                    </div>
                  ))}
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </div>
  );
}
