import { useEffect, useMemo, useRef, useState } from 'react';
import { exitCostFraction } from '@core/exitModel';
import type { ModelInfo, Signal, SignalStatus, Verdict } from '@core/types';
import {
  executeSwap,
  getGuard,
getTrending,
  prepareSwap,
  SwapRequestError,
  type GuardResponse,
type TrendingEntry,
  type Health,
} from '../../lib/api';
import { base64ToBytes, bytesToBase64, type ConnectedWallet } from '../../lib/wallet';
import { usd } from '../../lib/format';
import { loadSettings, appendHistory } from '../lib/storage';
import { ExitCostCurve } from '../components/ExitCostCurve';
import { SignalsList, type SignalRowItem } from '../components/SignalsList';
import { StatValue } from '../components/StatValue';
import { SwapGuard } from '../components/SwapGuard';
import { VerdictBadge } from '../components/VerdictBadge';
import { IconRefresh, IconSearch } from '../components/Icons';
import type { CurvePoint, ExitLimitPct, StressCase, Verdict as DesignVerdict } from '../types/ui';

const DEBOUNCE_MS = 280;
const LIMITS: ExitLimitPct[] = [2, 5, 10];
// Bonk — the marquee long-tail token, loaded on arrival so the page shows real output before any wallet connects.
const DEFAULT_MINT = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';
// While the user is idle, the Check screen advances to the next trending mint every ROTATE_MS.
const ROTATE_MS = 5000;

function toDesignVerdict(v: Verdict): DesignVerdict | null {
  return v === 'UNAVAILABLE' ? null : v;
}

function statusPhrase(status: SignalStatus): string {
  switch (status) {
    case 'OK':
      return 'Within normal range';
    case 'WARN':
      return 'Worth reviewing before you exit';
    case 'RISK':
      return 'Elevated risk';
    case 'UNAVAILABLE':
      return 'Could not be verified';
  }
}

function toSignalRows(signals: Signal[]): SignalRowItem[] {
  return signals.map((s) => ({
    id: s.key,
    label: s.label,
    valueText: s.value,
    statusText: s.note ?? statusPhrase(s.status),
    status: s.status === 'OK' ? 'ok' : s.status === 'UNAVAILABLE' ? 'unavailable' : 'caution',
    source: s.source,
    timestampIso: s.fetchedAt,
  }));
}

/** Build the three-curve design shape locally from the snapshot + model. Values in percent. */
function buildCurvePoints(
  model: ModelInfo | null,
  liquidityUsd: number | null,
  selectedSizeUsd: number,
  maxSafeSizeUsd: number | null,
): CurvePoint[] {
  if (!model || liquidityUsd === null || liquidityUsd <= 0) return [];
  const params = { coefficient: model.coefficient, exponent: model.exponent };
  const ceiling = Math.max(selectedSizeUsd * 3, (maxSafeSizeUsd ?? 0) * 1.5, 5000);
  const floor = Math.max(50, ceiling / 1000);
  const steps = 10;
  const points: CurvePoint[] = [];
  for (let i = 0; i < steps; i++) {
    const sizeUsd = floor * Math.pow(ceiling / floor, i / (steps - 1));
    const base = exitCostFraction(params, sizeUsd, liquidityUsd);
    const d30 = exitCostFraction(params, sizeUsd, liquidityUsd * 0.7);
    const d50 = exitCostFraction(params, sizeUsd, liquidityUsd * 0.5);
    points.push({
      sizeUsd,
      baseImpactPct: base !== null ? base * 100 : null,
      drop30ImpactPct: d30 !== null ? d30 * 100 : null,
      drop50ImpactPct: d50 !== null ? d50 * 100 : null,
    });
  }
  return points;
}

function shortMint(mint: string): string {
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

export function CheckPage({
  health,
  wallet,
  onRequestConnect,
}: {
  health: Health | null;
  wallet: ConnectedWallet | null;
  onRequestConnect: () => void;
}) {
  const walletKey = wallet?.address ?? 'demo';
  const isDemo = health?.mode === 'demo';

  const [mint, setMint] = useState('');
  const [submittedMint, setSubmittedMint] = useState('');
  const [sizeUsd, setSizeUsd] = useState(5000);
  const [sizeInput, setSizeInput] = useState('5000');
  const [limitPct, setLimitPct] = useState<ExitLimitPct>(() => loadSettings(walletKey).defaultLimitPct);
  const [activeStress, setActiveStress] = useState<StressCase | 'all'>('all');
  const [data, setData] = useState<GuardResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [reloadToken, setReloadToken] = useState(0);
const [trending, setTrending] = useState<TrendingEntry[]>([]);
const [rotateIndex, setRotateIndex] = useState(0);
const [rotating, setRotating] = useState(false);
const [paused, setPaused] = useState(false);

  const [signing, setSigning] = useState(false);
  const [swapStatus, setSwapStatus] = useState<{ type: 'ok' | 'error'; message: string; txSig?: string } | null>(null);

  const abortRef = useRef<AbortController | null>(null);

  // Deep-link prefill: #/check?mint=…&size=…
  useEffect(() => {
    const hash = window.location.hash;
    const qi = hash.indexOf('?');
        const params = qi === -1 ? new URLSearchParams() : new URLSearchParams(hash.slice(qi + 1));
    const m = params.get('mint');
    const s = params.get('size');
    if (m) {
// A deep-linked mint is the user's own choice; never rotate it away.
setPaused(true);
      setMint(m);
      setSubmittedMint(m);
} else {
setMint(DEFAULT_MINT);
setSubmittedMint(DEFAULT_MINT);
    }
    if (s) {
      const parsed = Number(s);
      if (Number.isFinite(parsed) && parsed > 0) {
        setSizeUsd(parsed);
        setSizeInput(String(parsed));
      }
    }
  }, []);

  useEffect(() => {
    if (!submittedMint) return;
    const controller = new AbortController();
    abortRef.current?.abort();
    abortRef.current = controller;
    setBusy(true);
    setError(null);
    setSwapStatus(null);

    const timer = window.setTimeout(() => {
      getGuard(submittedMint, sizeUsd, limitPct, false, controller.signal)
        .then((response) => {
          setData(response);
// Rotation checks are page motion, not user decisions; keep them out of history.
if (rotating) { setBusy(false); return; }
          setBusy(false);
          appendHistory(walletKey, {
            timestampIso: new Date().toISOString(),
            action: 'Check',
            mint: response.snapshot.mint,
            symbol: response.snapshot.symbol.value ?? shortMint(response.snapshot.mint),
            sizeUsd,
            limitPct,
            verdict: toDesignVerdict(response.assessment.verdict),
          });
        })
        .catch((cause: unknown) => {
          if (controller.signal.aborted) return;
          setData(null);
          setError(cause instanceof Error ? cause.message : String(cause));
          setBusy(false);
        });
    }, DEBOUNCE_MS);

    return () => {
      window.clearTimeout(timer);
      controller.abort();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [submittedMint, sizeUsd, limitPct, reloadToken]);

// Relentless refresh: reload the trending list every 60s (the server cache window) so the
// rotation always cycles tokens that are hot right now, not just what was hot at mount.
useEffect(() => {
const id = window.setInterval(() => {
getTrending().then((response) => setTrending(response.entries)).catch(() => {});
}, 60_000);
return () => window.clearInterval(id);
}, []);

// Trending rotation: fetch the hot-mint list once, then advance every ROTATE_MS until the
// user interacts. A failed fetch simply means no rotation; the check errors surface it.
useEffect(() => {
const controller = new AbortController();
getTrending(controller.signal)
.then((response) => setTrending(response.entries))
.catch(() => setTrending([]));
return () => controller.abort();
}, []);

useEffect(() => {
// Wait for the current check to settle before advancing: a rotation that aborts
// the in-flight check would leave the page blank when checks outlive ROTATE_MS.
if (paused || busy || trending.length < 2) return;
const timer = window.setTimeout(() => {
const next = (rotateIndex + 1) % trending.length;
const entry = trending[next];
if (!entry) return;
setRotateIndex(next);
setRotating(true);
setMint(entry.mint);
setSubmittedMint(entry.mint);
}, ROTATE_MS);
return () => window.clearTimeout(timer);
}, [paused, busy, trending, rotateIndex]);

function pauseRotation() {
setPaused(true);
setRotating(false);
}

  const assessment = data?.assessment ?? null;
  const guard = data?.guard ?? null;
  const quote = data?.quote ?? null;
  const snapshot = data?.snapshot ?? null;
  const designVerdict = assessment ? toDesignVerdict(assessment.verdict) : null;

  const curvePoints = useMemo(
    () =>
      assessment && snapshot
        ? buildCurvePoints(assessment.model, snapshot.liquidityUsd.value, sizeUsd, assessment.maxSafeSizeUsd)
        : [],
    [assessment, snapshot, sizeUsd],
  );

  const signalRows = useMemo(() => (assessment ? toSignalRows(assessment.signals) : []), [assessment]);

  function submit(e: React.FormEvent) {
    e.preventDefault();
pauseRotation();
    const trimmed = mint.trim();
    if (!trimmed) return;
    setSubmittedMint(trimmed);
    setReloadToken((t) => t + 1);
  }

  function changeSize(next: number) {
pauseRotation();
    if (!Number.isFinite(next) || next <= 0) return;
    setSizeUsd(next);
    setSizeInput(String(Math.round(next)));
  }

  async function handleSign() {
    if (!wallet || !assessment || !guard) return;
    setSigning(true);
    setSwapStatus(null);
    try {
      // The user confirmed by clicking sign after seeing the verdict; for WARN the
      // SwapGuard sign button only fires once the accept checkbox is ticked. The server
      // remains the authority and still refuses a BLOCK-level quote.
      const confirmed = designVerdict === 'WARN';
      const built = await prepareSwap({
        mint: submittedMint,
        taker: wallet.address,
        sizeUsd,
        limitPct,
        confirmed,
      });
      const signed = await wallet.signTransaction(base64ToBytes(built.order.transaction));
      const executed = await executeSwap(bytesToBase64(signed), built.order.requestId);
      if (executed.signature) {
        setSwapStatus({ type: 'ok', message: 'Swap sent.', txSig: executed.signature });
        appendHistory(walletKey, {
          timestampIso: new Date().toISOString(),
          action: 'Swap confirmed',
          mint: submittedMint,
          symbol: snapshot?.symbol.value ?? shortMint(submittedMint),
          sizeUsd,
          limitPct,
          verdict: designVerdict,
          txSignature: executed.signature,
        });
      } else {
        setSwapStatus({ type: 'error', message: executed.error ?? 'Swap was refused.' });
      }
    } catch (cause) {
      const refused = cause instanceof SwapRequestError && cause.status === 409;
      setSwapStatus({
        type: 'error',
        message: refused
          ? `The guard would not let this exact transaction through. ${cause instanceof Error ? cause.message : ''}`
          : cause instanceof Error
            ? cause.message
            : String(cause),
      });
    } finally {
      setSigning(false);
    }
  }

  const symbolLabel = snapshot?.symbol.value ?? (snapshot ? shortMint(snapshot.mint) : 'token');

  return (
    <main className="max-w-[1240px] mx-auto px-4 sm:px-6 py-8 flex flex-col gap-8">
      <header className="flex flex-col gap-1.5">
        <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight text-text">Check an exit</h1>
        <p className="text-sm text-muted">
          Model the slippage cost of selling a position before you sign it.
        </p>
      </header>

      <form onSubmit={submit} className="flex flex-col sm:flex-row gap-3">
        <div className="flex-1 relative">
          <IconSearch className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-text-quiet" />
          <input
            type="text"
            value={mint}
            onChange={(e) => { setMint(e.target.value); pauseRotation(); }}
            placeholder="Token mint address"
            spellCheck={false}
            autoComplete="off"
            className="w-full h-11 pl-9 pr-3 bg-surface border border-border rounded-lg text-sm text-text placeholder:text-text-quiet focus:outline-none focus:border-accent-border interactive-transition"
          />
        </div>
        <div className="relative w-full sm:w-40">
          <span className="absolute left-3 top-1/2 -translate-y-1/2 text-sm text-text-quiet">$</span>
          <input
            type="text"
            inputMode="numeric"
            value={sizeInput}
            onChange={(e) => { setSizeInput(e.target.value.replace(/[^0-9]/g, '')); pauseRotation(); }}
            onBlur={() => changeSize(Number(sizeInput))}
            placeholder="Size"
            className="w-full h-11 pl-7 pr-3 bg-surface border border-border rounded-lg text-sm font-mono-num text-text placeholder:text-text-quiet focus:outline-none focus:border-accent-border interactive-transition"
          />
        </div>
        <button
          type="submit"
          disabled={!mint.trim() || busy}
          className="h-11 px-5 bg-accent text-bg text-sm font-medium rounded-lg disabled:opacity-50 interactive-transition shrink-0"
        >
          {busy ? 'Checking…' : 'Check'}
        </button>
      </form>

      {isDemo && (
        <div className="px-4 py-2.5 bg-surface border border-border rounded-lg text-xs text-muted">
          Demo mode serves recorded snapshots. Checks run against fixtures; no live swap is built or sent.
        </div>
      )}

      {rotating && trending.length >= 2 && (
<div className="text-xs text-text-quiet">
Cycling trending tokens · type a mint to stop
</div>
)}

{error && (
        <div className="px-4 py-3 bg-surface border border-border rounded-lg text-sm text-block">
          {error}
        </div>
      )}

      {!submittedMint && !data && !error && (
        <div className="py-16 text-center text-sm text-muted">
          Enter a mint address to model an exit.
        </div>
      )}

      {assessment && snapshot && guard && quote && (
<div key={snapshot.mint} className="flex flex-col gap-8 verdict-enter">
                  <section className="flex flex-col gap-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3">
                <h2 className="text-lg font-semibold text-text">{symbolLabel}</h2>
                <VerdictBadge verdict={designVerdict} />
                <span className="text-xs font-mono-num text-text-quiet">{shortMint(snapshot.mint)}</span>
              </div>
              <div className="flex items-center gap-1 p-1 bg-bg border border-border rounded-lg">
                <span className="px-2 text-xs text-text-quiet">Limit</span>
                {LIMITS.map((l) => (
                  <button
                    key={l}
                    type="button"
                    onClick={() => { setLimitPct(l); pauseRotation(); }}
                    className={`px-2.5 py-1 text-xs font-mono-num rounded-md interactive-transition ${
                      limitPct === l
                        ? 'bg-accent-tint text-accent border border-accent-border font-medium'
                        : 'text-muted hover:text-text border border-transparent'
                    }`}
                  >
                    {l}%
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => { pauseRotation(); setReloadToken((t) => t + 1); }}
                  className="ml-1 p-1.5 text-muted hover:text-text interactive-transition"
                  aria-label="Refresh"
                >
                  <IconRefresh className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div className="p-5 bg-surface border border-border rounded-lg">
                <StatValue
                  label="Estimated exit cost"
                  size="hero"
                  metric={{
                    value: assessment.exitCostPct !== null ? `${assessment.exitCostPct.toFixed(2)}%` : null,
                    source: 'Model',
                    timestampIso: assessment.asOf,
                    isEstimate: true,
                  }}
                />
              </div>
              <div className="p-5 bg-surface border border-border rounded-lg">
                <StatValue
                  label="Exit cost in USD"
                  metric={{
                    value: assessment.exitCostUsd !== null ? usd(assessment.exitCostUsd) : null,
                    source: 'Model',
                    timestampIso: assessment.asOf,
                    isEstimate: true,
                  }}
                />
              </div>
              <div className="p-5 bg-surface border border-border rounded-lg">
                <StatValue
                  label="Max safe size"
                  metric={{
                    value: assessment.maxSafeSizeUsd !== null ? usd(assessment.maxSafeSizeUsd) : null,
                    source: 'Model',
                    timestampIso: assessment.asOf,
                    isEstimate: true,
                  }}
                />
              </div>
            </div>
          </section>

          <SwapGuard
            symbol={symbolLabel}
            sizeUsd={sizeUsd}
            maxSafeSizeUsd={assessment.maxSafeSizeUsd}
            limitPct={limitPct}
            verdict={designVerdict}
            jupiterImpactPct={{ value: quote.quoteCostPct, source: 'Jupiter', timestampIso: quote.fetchedAt }}
            route={quote.route ?? null}
            expectedOutUsdc={
              quote.outAmount
                ? (Number(quote.outAmount) / 1_000_000).toLocaleString(undefined, { maximumFractionDigits: 2 })
                : null
            }
            modelVsQuoteMismatch={guard.mismatch}
            walletConnected={wallet !== null}
            signing={signing}
            swapStatus={swapStatus}
            onResizeToSafe={(safeUsd) => changeSize(safeUsd)}
            onRequestSign={() => void handleSign()}
            onConnectWallet={onRequestConnect}
          />

          <ExitCostCurve
            points={curvePoints}
            selectedSizeUsd={sizeUsd}
            limitPct={limitPct}
            activeStress={activeStress}
            onStressChange={setActiveStress}
            selectedBasePct={assessment.exitCostPct}
          />

          <SignalsList rows={signalRows} />
        </div>
      )}
    </main>
  );
}