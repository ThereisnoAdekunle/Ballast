import { useState } from 'react';
import type { ExecutedSwap } from '../lib/api';
import { executeSwap, prepareSwap, SwapRequestError } from '../lib/api';
import { usd } from '../lib/format';
import { base64ToBytes, bytesToBase64, type ConnectedWallet } from '../lib/wallet';
import { trackSwapAttempt, trackSwapExecution } from '../lib/metrics';

type Step = 'idle' | 'building' | 'signing' | 'sending';

const STEP_LABEL: Record<Exclude<Step, 'idle'>, string> = {
  building: 'Asking Jupiter to build the swap…',
  signing: 'Waiting for your wallet to sign…',
  sending: 'Sending the signed swap…',
};

/**
 * Turns an allowed guard decision into a real swap: the server builds the transaction for this
 * wallet, the wallet signs it, and the server forwards the signed bytes to Jupiter. Every step
 * is visible, and nothing is sent until the user presses the button on this panel.
 */
export function SwapPanel({
  mint,
  mintSymbol,
  sizeUsd,
  limitPct,
  confirmed,
  wallet,
  demo,
  onConnect,
  preview = false,
  previewSignature,
}: {
  mint: string;
  mintSymbol: string | null;
  sizeUsd: number;
  limitPct: number;
  confirmed: boolean;
  wallet: ConnectedWallet | null;
  demo: boolean;
  onConnect: () => void;
  /** Design-gallery only: renders states without building or sending a transaction. */
  preview?: boolean;
  previewSignature?: string;
}) {
  const [step, setStep] = useState<Step>('idle');
  const [error, setError] = useState<string | null>(null);
  const [refused, setRefused] = useState(false);
  const [result, setResult] = useState<ExecutedSwap | null>(null);
  const [requestId, setRequestId] = useState<string | null>(null);

  const signature = previewSignature ?? (typeof result?.signature === 'string' ? result.signature : null);
  const working = step !== 'idle';

  async function run() {
    if (!wallet) return;
    setError(null);
    setRefused(false);
    setResult(null);
    trackSwapAttempt();

    try {
      setStep('building');
      const built = await prepareSwap({
        mint,
        taker: wallet.address,
        sizeUsd,
        limitPct,
        confirmed,
      });
      setRequestId(built.order.requestId);

      setStep('signing');
      const signed = await wallet.signTransaction(base64ToBytes(built.order.transaction));

      setStep('sending');
      const executed = await executeSwap(bytesToBase64(signed), built.order.requestId);
      setResult(executed);
      setRefused(executed.error !== undefined && executed.signature === undefined);
    if (executed.signature) trackSwapExecution();
    } catch (cause) {
      if (cause instanceof SwapRequestError && cause.status === 409) {
        setRefused(true);
      }
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setStep('idle');
    }
  }

  if (demo) {
    return (
      <section className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6">
        <h2 className="text-base font-medium">Sign the swap</h2>
        <p className="mt-1 text-sm text-[var(--muted)]">
          Demo mode serves recorded snapshots, so it will not build or send a live transaction.
          Add a CoinGecko key, unset <code className="mono">TAILGUARD_DEMO</code>, and this panel
          signs a real mainnet swap.
        </p>
      </section>
    );
  }

  return (
    <section
      className="rounded-[var(--radius-m)] border border-[var(--line)] bg-[var(--surface)] p-6"
      aria-labelledby="swap-panel-headline"
    >
      <h2 id="swap-panel-headline" className="text-base font-medium">
        Sign the swap
      </h2>
      <p className="mt-1 max-w-prose text-sm text-[var(--muted)]">
        The guard allowed this exit. Signing sends a real mainnet swap of {usd(sizeUsd)} of{' '}
        {mintSymbol ?? 'this token'} to USDC at up to 0.5% slippage. Tailguard never sees your key;
        your wallet signs one transaction and this page forwards the signed bytes.
      </p>

      <div className="mt-4 flex flex-wrap items-center gap-2">
        {wallet ? (
          <button
            type="button"
            onClick={() => void run()}
            disabled={working || preview}
            className="min-h-11 rounded-[var(--radius-s)] bg-[var(--accent)] px-4 text-sm font-medium text-[var(--accent-fg)] disabled:opacity-50"
          >
            {step === 'idle' ? `Sign and sell ${usd(sizeUsd)}` : STEP_LABEL[step]}
          </button>
        ) : (
          <button
            type="button"
            onClick={onConnect}
            disabled={preview}
            className="min-h-11 rounded-[var(--radius-s)] border border-[var(--accent)] px-4 text-sm font-medium text-[var(--accent)] disabled:opacity-50"
          >
            Connect a wallet to sign
          </button>
        )}
        {wallet && (
          <span className="mono text-xs text-[var(--muted)]">
            signer {wallet.name} · {wallet.address.slice(0, 4)}…{wallet.address.slice(-4)}
          </span>
        )}
      </div>

      {result?.error && !signature && (
        <p className="mt-3 text-sm text-[var(--block)]">
          {result.error}
          {result.code !== undefined ? ` (code ${String(result.code)})` : ''}
        </p>
      )}

      {error && (
        <p className={`mt-3 text-sm ${refused ? 'text-[var(--warn)]' : 'text-[var(--block)]'}`}>
          {refused ? 'The guard would not let this exact transaction through. ' : ''}
          {error}
        </p>
      )}

      {signature && (
        <div className="mt-3 rounded-[var(--radius-s)] bg-[var(--bg)] p-3">
          <p className="text-sm text-[var(--ok)]">Swap sent.</p>
          <p className="mono mt-1 break-all text-xs">{signature}</p>
          <a
            href={`https://solscan.io/tx/${signature}`}
            target="_blank"
            rel="noreferrer"
            className="mt-2 inline-flex min-h-11 items-center text-sm underline underline-offset-2"
          >
            View on Solscan
          </a>
          {result?.status && (
            <p className="mt-1 text-xs text-[var(--muted)]">Jupiter status: {result.status}</p>
          )}
        </div>
      )}

      {requestId && !signature && (
        <p className="mono mt-3 text-xs text-[var(--muted)]">request {requestId}</p>
      )}
    </section>
  );
}