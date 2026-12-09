import { useEffect, useState } from 'react';
import type { WalletHoldingRow } from '../types/ui';
import { loadBasis, saveBasis } from '../lib/storage';
import { downloadPnlCard } from '../lib/pnlCard';
import { getOnchainBasis } from '../../lib/api';
import { VerdictBadge } from './VerdictBadge';

function fmtUsd(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: digits })}`;
}

function fmtAmount(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: value < 1 ? 6 : 2 });
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="p-3 bg-bg border border-border rounded-md">
      <dt className="text-xs text-muted">{label}</dt>
      <dd className="text-sm font-mono-num text-text mt-1 break-words">{value}</dd>
    </div>
  );
}

export function HoldingDetail({
  row,
  address,
 onClose,
  onCheck,
}: {
  row: WalletHoldingRow;
  /** Wallet whose history the on-chain basis scan replays. Null disables the scan button. */
 address: string | null;
 onClose: () => void;
  onCheck?: (mint: string, sizeUsd: number) => void;
}) {
  const [basisInput, setBasisInput] = useState(() => {
    const saved = loadBasis(row.mint);
    return saved === null ? '' : String(saved);
  });

  const [basisBusy, setBasisBusy] = useState(false);
 const [basisError, setBasisError] = useState<string | null>(null);
 /** Coverage note for a basis that came from the on-chain scan rather than typing. */
 const [basisCoverage, setBasisCoverage] = useState<string | null>(null);

 useEffect(() => {
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose();
    }
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const valueUsd = row.balanceUsd.value;
  const priceUsd = valueUsd !== null && row.balanceUi > 0 ? valueUsd / row.balanceUi : null;
  const exitCostUsd = row.exitCostUsd.value;
  const exitCostPct = row.exitCostPct.value;
  // Model estimate, labeled as such everywhere it appears.
  const proceedsUsd = valueUsd !== null && exitCostUsd !== null ? valueUsd - exitCostUsd : null;

  const trimmed = basisInput.trim();
  const parsed = trimmed === '' ? Number.NaN : Number(trimmed);
  const basisUsd = Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  const pnlUsd = proceedsUsd !== null && basisUsd !== null ? proceedsUsd - basisUsd : null;
  const pnlPct = pnlUsd !== null && basisUsd !== null && basisUsd > 0 ? (pnlUsd / basisUsd) * 100 : null;

  /** Replays the wallet's on-chain history and fills the basis with the derived estimate. */
 async function handleOnchainEstimate() {
 if (!address || basisBusy) return;
 setBasisBusy(true);
 setBasisError(null);
 try {
 const result = await getOnchainBasis(address, row.mint);
 if (result.basisUsd === null) {
 setBasisError('No priced buys in the scanned history — enter the basis manually or it stays Unavailable.');
 return;
 }
 commitBasis(result.basisUsd.toFixed(2));
 const since =
 result.windowStartIso !== null
 ? ` since ${new Date(result.windowStartIso).toLocaleDateString()}`
 : '';
 setBasisCoverage(
 `Onchain estimate · ${result.scannedCount} transactions scanned${since}${result.truncated ? ' (capped, older history not included)' : ''}${result.partial ? ' (partial scan — time budget reached)' : ''}`,
 );
 } catch (cause: unknown) {
 setBasisError(cause instanceof Error ? cause.message : String(cause));
 } finally {
 setBasisBusy(false);
 }
 }

 function commitBasis(raw: string) {
    setBasisInput(raw);
    const value = raw.trim() === '' ? Number.NaN : Number(raw);
    saveBasis(row.mint, Number.isFinite(value) && value >= 0 ? value : null);
  }

  async function handleDownload() {
    await downloadPnlCard({
      symbol: row.symbol,
      mint: row.mint,
      amountHeld: row.balanceUi,
      priceUsd,
      valueUsd,
      exitCostUsd,
      exitCostPct,
      proceedsUsd,
      basisUsd,
      pnlUsd,
      pnlPct,
      basisLabel: basisCoverage !== null ? 'onchain estimate' : 'entered by you',
 verdict: row.verdict,
      generatedAtIso: new Date().toISOString(),
    });
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-bg/80"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label={`${row.symbol} position detail`}
    >
      <div
        className="w-full max-w-lg bg-surface border border-border rounded-lg p-5 sm:p-6 flex flex-col gap-4 max-h-[85vh] overflow-y-auto"
        onClick={(event) => event.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-text">{row.symbol}</h2>
            <div className="text-xs font-mono-num text-text-quiet">
              {row.mint.slice(0, 4)}…{row.mint.slice(-4)}
            </div>
          </div>
          <div className="flex items-center gap-3">
            <VerdictBadge verdict={row.verdict} size="sm" />
            <button
              type="button"
              onClick={onClose}
              className="text-xs text-muted hover:text-text interactive-transition"
            >
              Close
            </button>
          </div>
        </div>

        <dl className="grid grid-cols-2 gap-3">
          <Stat label="Amount held" value={fmtAmount(row.balanceUi)} />
          <Stat label="Price" value={fmtUsd(priceUsd, 6)} />
          <Stat label="Position value" value={fmtUsd(valueUsd, 2)} />
          <Stat
            label="Exit cost (Model est.)"
            value={
              exitCostUsd === null && exitCostPct === null
                ? 'Unavailable'
                : `${fmtUsd(exitCostUsd, 0)}${exitCostPct !== null ? ` · ${exitCostPct.toFixed(2)}%` : ''}`
            }
          />
          <Stat label="Proceeds if sold now" value={fmtUsd(proceedsUsd, 2)} />
          <Stat label={basisCoverage === null ? 'Cost basis (you)' : 'Cost basis (onchain est.)'} value={basisUsd === null ? 'Unavailable' : fmtUsd(basisUsd, 2)} />
        </dl>

        <div
          className={`p-4 rounded-md border ${
            pnlUsd === null
              ? 'border-border bg-bg'
              : pnlUsd >= 0
                ? 'border-clear-border bg-clear-tint'
                : 'border-block-border bg-block-tint'
          }`}
        >
          <div className="flex items-center justify-between gap-3">
            <span className="text-xs text-muted">Net P&L if sold now</span>
            <span
              className={`text-lg font-semibold font-mono-num ${
                pnlUsd === null ? 'text-muted' : pnlUsd >= 0 ? 'text-clear' : 'text-block'
              }`}
            >
              {pnlUsd === null ? 'Unavailable' : fmtUsd(pnlUsd, 2)}
              {pnlPct !== null ? ` (${pnlPct >= 0 ? '+' : ''}${pnlPct.toFixed(2)}%)` : ''}
            </span>
          </div>
          <label className="mt-3 flex items-center gap-2 text-xs text-muted">
            What you paid (USD)
            <input
              type="number"
              min="0"
              step="any"
              value={basisInput}
              onChange={(event) => {
 setBasisCoverage(null);
 commitBasis(event.target.value);
 }}
              placeholder="enter cost basis"
              className="w-32 h-8 px-2 bg-bg border border-border rounded-md text-xs font-mono-num text-text placeholder:text-text-quiet focus:border-accent-border outline-none"
            />
          </label>
 <div className="mt-3 flex flex-wrap items-center gap-2">
 <button
 type="button"
 onClick={() => void handleOnchainEstimate()}
 disabled={basisBusy || address === null}
 className="h-8 px-3 bg-surface-elevated border border-border-strong text-xs font-medium text-text rounded-md disabled:opacity-50 hover:border-accent-border interactive-transition"
 >
 {basisBusy ? 'Scanning history…' : 'Use onchain estimate'}
 </button>
 {basisCoverage && <span className="text-xs text-text-quiet">{basisCoverage}</span>}
 {basisError && <span className="text-xs text-block">{basisError}</span>}
 </div>
          {basisUsd === null && (
            <p className="mt-2 text-xs text-text-quiet">
              P&L stays Unavailable until you enter what you paid or scan the history for an estimate.
            </p>
          )}
        </div>

        {row.reasons.length > 0 && (
          <ul className="flex flex-col gap-1.5 text-xs text-muted">
            {row.reasons.map((reason, index) => (
              <li key={index}>
                {reason.message} <span className="text-text-quiet">· {reason.source}</span>
              </li>
            ))}
          </ul>
        )}

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => void handleDownload()}
            className="h-10 px-4 bg-accent text-bg text-sm font-medium rounded-lg interactive-transition"
          >
            Download PnL card
          </button>
          {onCheck && (
            <button
              type="button"
              onClick={() => onCheck(row.mint, valueUsd ?? 1000)}
              className="h-10 px-4 bg-surface-elevated border border-border-strong text-sm font-medium text-text rounded-lg interactive-transition hover:border-accent-border"
            >
              Check this token
            </button>
          )}
        </div>
      </div>
    </div>
  );
}