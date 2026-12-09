/**
 * Swap guard.
 *
 * The last decision before a transaction is built: may this exit proceed, and on what terms?
 * It is pure, so the rule can be tested without a wallet, a network or a signature.
 *
 * Precedence, strongest reason first:
 *   1. no verdict                     -> block (the risk is unknown, so the swap is not guarded)
 *   2. BLOCK verdict                  -> block, offer the largest size that clears the limit
 *   3. live quote far above the limit -> block (the market disagrees with the model)
 *   4. live quote above the limit     -> confirm (the market disagrees with a CLEAR model)
 *   5. WARN verdict                   -> confirm
 *   6. otherwise                      -> allow
 *
 * A confirmation is not a soft block: the user sees the reason, and the choice to sign stays
 * theirs. Nothing here signs, submits or holds a key.
 */
import type { Verdict } from './types.js';

export type GuardAction = 'allow' | 'confirm' | 'block';

export interface GuardInput {
  verdict: Verdict;
  sizeUsd: number;
  limitPct: number;
  /** Model estimate, in percent. Null when the model could not price the exit. */
  modelCostPct: number | null;
  /** Cost implied by a live Jupiter quote, in percent. Null when the quote failed. */
  quoteCostPct: number | null;
  maxSafeSizeUsd: number | null;
  /** True only when the user has already seen and accepted the confirmation reason. */
  confirmed?: boolean;
}

export interface GuardDecision {
  action: GuardAction;
  /** One sentence, safe to show the user verbatim. */
  reason: string;
  /** The size the user could switch to and still clear the limit, when one is known. */
  suggestedSizeUsd: number | null;
  /** True when the live quote and the model disagree enough to be worth showing. */
  mismatch: boolean;
}

/** A quote is "materially above" the model when it exceeds both the model and the limit. */
function quoteDisagrees(quoteCostPct: number, modelCostPct: number | null): boolean {
  if (modelCostPct === null) return true;
  return quoteCostPct > Math.max(modelCostPct * 2, modelCostPct + 1);
}

function suggestion(maxSafeSizeUsd: number | null, sizeUsd: number): number | null {
  if (maxSafeSizeUsd === null || !Number.isFinite(maxSafeSizeUsd)) return null;
  if (maxSafeSizeUsd >= sizeUsd) return null;
  return Math.max(1, Math.floor(maxSafeSizeUsd));
}

export function guardSwap(input: GuardInput): GuardDecision {
  const { verdict, sizeUsd, limitPct, modelCostPct, quoteCostPct, maxSafeSizeUsd } = input;
  const suggested = suggestion(maxSafeSizeUsd, sizeUsd);

  if (verdict === 'UNAVAILABLE' || modelCostPct === null) {
    return {
      action: 'block',
      reason:
        'Ballast could not estimate this exit, so it will not pass the swap. Check again when the data is available.',
      suggestedSizeUsd: null,
      mismatch: false,
    };
  }

  if (verdict === 'BLOCK') {
    return {
      action: 'block',
      reason:
        suggested === null
          ? `This exit is estimated at ${modelCostPct.toFixed(2)}%, beyond your ${limitPct}% limit.`
          : `This exit is estimated at ${modelCostPct.toFixed(2)}%, beyond your ${limitPct}% limit. The largest size that clears it is $${suggested.toLocaleString('en-US')}.`,
      suggestedSizeUsd: suggested,
      mismatch: false,
    };
  }

  if (quoteCostPct !== null) {
    const quotedVerdict: Verdict =
      quoteCostPct <= limitPct ? 'CLEAR' : quoteCostPct <= limitPct * 2 ? 'WARN' : 'BLOCK';
    const mismatch = quoteDisagrees(quoteCostPct, modelCostPct);

    if (quotedVerdict === 'BLOCK') {
      return {
        action: 'block',
        reason: `The live quote prices this exit at ${quoteCostPct.toFixed(2)}%, more than twice your ${limitPct}% limit. Signing is disabled.`,
        suggestedSizeUsd: suggested,
        mismatch,
      };
    }

    if (quotedVerdict === 'WARN' || mismatch) {
      if (input.confirmed) {
        return {
          action: 'allow',
          reason: `Confirmed. The live quote prices this exit at ${quoteCostPct.toFixed(2)}%.`,
          suggestedSizeUsd: suggested,
          mismatch,
        };
      }
      return {
        action: 'confirm',
        reason: mismatch
          ? `The live quote prices this exit at ${quoteCostPct.toFixed(2)}%, above the model's ${modelCostPct.toFixed(2)}%. Confirm that you accept it.`
          : `The live quote prices this exit at ${quoteCostPct.toFixed(2)}%, above your ${limitPct}% limit but within twice it.`,
        suggestedSizeUsd: suggested,
        mismatch,
      };
    }
  }

  if (verdict === 'WARN') {
    if (input.confirmed) {
      return {
        action: 'allow',
        reason: `Confirmed. This exit is estimated at ${modelCostPct.toFixed(2)}% against your ${limitPct}% limit.`,
        suggestedSizeUsd: suggested,
        mismatch: false,
      };
    }
    return {
      action: 'confirm',
      reason: `This exit is estimated at ${modelCostPct.toFixed(2)}%, above your ${limitPct}% limit but within twice it.`,
      suggestedSizeUsd: suggested,
      mismatch: false,
    };
  }

  return {
    action: 'allow',
    reason:
      quoteCostPct === null
        ? `Estimated at ${modelCostPct.toFixed(2)}%, within your ${limitPct}% limit. No live quote was available to cross-check it.`
        : `Estimated at ${modelCostPct.toFixed(2)}% and quoted at ${quoteCostPct.toFixed(2)}%, within your ${limitPct}% limit.`,
    suggestedSizeUsd: null,
    mismatch: false,
  };
}