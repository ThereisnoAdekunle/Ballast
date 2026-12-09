import { useEffect, useState } from 'react';
import type { AttributedValue, ExitLimitPct, RouteHopView, Verdict } from '../types/ui';
import { IconBlockOctagon, IconWarnTriangle } from './Icons';
import { ProvenanceMeta } from './ProvenanceMeta';
import { VerdictBadge } from './VerdictBadge';

interface SwapGuardProps {
  symbol: string;
  sizeUsd: number;
  maxSafeSizeUsd: number | null;
  limitPct: ExitLimitPct;
  verdict: Verdict | null;
  jupiterImpactPct: AttributedValue<number>;
  modelVsQuoteMismatch: boolean;
  /** The per-DEX route Jupiter chose for this quote; null when it carried no usable plan. */
  route?: RouteHopView[] | null;
  expectedOutUsdc?: string | null;
  walletConnected: boolean;
  signing?: boolean;
  swapStatus?: { type: 'ok' | 'error'; message: string; txSig?: string } | null;
  onResizeToSafe: (safeUsd: number) => void;
  onRequestSign: () => void;
  onConnectWallet: () => void;
}

export function SwapGuard({
  symbol,
  sizeUsd,
  maxSafeSizeUsd,
  limitPct,
  verdict,
  jupiterImpactPct,
  modelVsQuoteMismatch,
  route,
  expectedOutUsdc,
  walletConnected,
  signing = false,
  swapStatus = null,
  onResizeToSafe,
  onRequestSign,
  onConnectWallet,
}: SwapGuardProps) {
  const [warnConfirmed, setWarnConfirmed] = useState(false);

  useEffect(() => {
    setWarnConfirmed(false);
  }, [symbol, sizeUsd, verdict, limitPct]);

  const canSign =
    walletConnected &&
    !signing &&
    verdict !== null &&
    verdict !== 'BLOCK' &&
    (verdict === 'CLEAR' || (verdict === 'WARN' && warnConfirmed));

  const frameClass =
    verdict === 'BLOCK'
      ? 'border-block-border bg-surface'
      : verdict === 'WARN'
      ? 'border-warn-border bg-surface'
      : verdict === 'CLEAR'
      ? 'border-clear-border bg-surface'
      : 'border-border bg-surface';

  return (
    <section
      aria-label="Swap execution guard"
      className={`p-5 sm:p-6 rounded-lg border flex flex-col gap-4 ${frameClass}`}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-3">
          <VerdictBadge verdict={verdict} />
          <div>
            <h2 className="text-base font-semibold text-text">
              Swap guard · Sell ${sizeUsd.toLocaleString()} {symbol}
            </h2>
            <p className="text-xs text-muted">
              Pre-execution risk gate comparing Jupiter quote against your {limitPct}% exit limit
            </p>
          </div>
        </div>

        <div className="flex flex-col items-start sm:items-end gap-1">
          <span className="text-sm font-mono-num text-text">
            Jupiter impact:{' '}
            <span className="font-semibold">
              {jupiterImpactPct.value !== null
                ? `${jupiterImpactPct.value.toFixed(2)}%`
                : 'Unavailable'}
            </span>
          </span>
          <ProvenanceMeta
            source={jupiterImpactPct.source}
            timestampIso={jupiterImpactPct.timestampIso}
            compact
          />
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 bg-bg border border-border rounded-md text-xs font-mono-num text-muted">
        <span>
          Route:{' '}
          <span className="text-text">
            {route && route.length > 0
              ? route.map((hop, i) => {
                  const label = `${hop.dex ?? 'Unknown pool'}${hop.percent !== null ? ` ${hop.percent}%` : ''}`;
                  return (
                    <span key={`${hop.ammKey ?? label}-${i}`}>
                      {i > 0 ? ' → ' : ''}
                      {hop.ammKey ? (
                        <a
                          href={`https://solscan.io/account/${hop.ammKey}`}
                          target="_blank"
                          rel="noreferrer"
                          className="underline underline-offset-2 hover:text-accent"
                        >
                          {label}
                        </a>
                      ) : (
                        label
                      )}
                    </span>
                  );
                })
              : 'Unavailable'}
          </span>
        </span>
        <span>
          Estimated proceeds:{' '}
          <span className="text-text font-medium">
            {expectedOutUsdc ? `$${expectedOutUsdc} USDC` : 'Unavailable'}
          </span>
        </span>
      </div>

      {modelVsQuoteMismatch && (
        <div className="flex items-start gap-2.5 p-3 bg-warn-tint border border-warn-border rounded-md text-xs text-warn">
          <IconWarnTriangle className="w-4 h-4 shrink-0 mt-0.5" />
          <span>
            Jupiter quote impact diverges from the constant-product pool estimate. Inspect route
            liquidity depth before signing.
          </span>
        </div>
      )}

      {verdict === 'WARN' && (
        <label className="flex items-center gap-2.5 p-3 rounded-md bg-warn-tint border border-warn-border text-sm text-text cursor-pointer select-none">
          <input
            type="checkbox"
            checked={warnConfirmed}
            onChange={(e) => setWarnConfirmed(e.target.checked)}
            className="w-4 h-4 accent-[var(--warn)]"
          />
          <span>
            I accept estimated exit cost above my {limitPct}% limit and want to review in wallet.
          </span>
        </label>
      )}

      {verdict === 'BLOCK' && (
        <div className="flex items-start gap-2.5 p-3 rounded-md bg-block-tint border border-block-border text-sm text-text">
          <IconBlockOctagon className="w-4 h-4 text-block shrink-0 mt-0.5" />
          <span>
            Signing is disabled because estimated exit cost exceeds 2x your {limitPct}% limit (or
            exit liquidity is zero). Resize within safe liquidity to unlock execution.
          </span>
        </div>
      )}

      {swapStatus && (
        <div
          className={`p-3 rounded-md border text-xs font-mono-num ${
            swapStatus.type === 'ok'
              ? 'border-clear-border bg-clear-tint text-clear'
              : 'border-block-border bg-block-tint text-block'
          }`}
        >
          <div>{swapStatus.message}</div>
          {swapStatus.txSig && (
            <a
              href={`https://solscan.io/tx/${swapStatus.txSig}`}
              target="_blank"
              rel="noreferrer"
              className="underline text-accent mt-1 inline-block"
            >
              View on Solscan ({swapStatus.txSig.slice(0, 8)}…)
            </a>
          )}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-3">
        {(verdict === 'WARN' || verdict === 'BLOCK') &&
          maxSafeSizeUsd !== null &&
          maxSafeSizeUsd >= 10 && (
            <button
              type="button"
              onClick={() => onResizeToSafe(Math.max(100, Math.floor(maxSafeSizeUsd)))}
              className="px-4 py-2 text-sm font-medium bg-accent-tint border border-accent-border text-accent rounded-lg interactive-transition hover:bg-surface-hover"
            >
              Resize to max safe size (${Math.floor(maxSafeSizeUsd).toLocaleString()})
            </button>
          )}

        {!walletConnected ? (
          <button
            type="button"
            onClick={onConnectWallet}
            className="px-4 py-2 text-sm font-medium bg-surface-elevated border border-border-strong text-text rounded-lg interactive-transition hover:bg-surface-hover"
          >
            Connect wallet to swap
          </button>
        ) : (
          <button
            type="button"
            disabled={!canSign}
            onClick={onRequestSign}
            className={`px-4 py-2 text-sm font-medium rounded-lg border interactive-transition ${
              canSign
                ? verdict === 'CLEAR'
                ? 'border-clear-border bg-clear-tint text-clear hover:bg-surface-hover'
                : 'border-warn-border bg-warn-tint text-warn hover:bg-surface-hover'
                : 'border-border bg-bg text-text-quiet cursor-not-allowed'
            }`}
          >
            {signing
              ? 'Awaiting wallet signature…'
              : verdict === 'BLOCK'
              ? 'Execution blocked'
              : verdict === 'WARN'
              ? 'Sign swap anyway'
              : 'Review & sign in wallet'}
          </button>
        )}
      </div>
    </section>
  );
}
