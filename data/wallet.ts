import type { Holding, PortfolioSummary, RiskResult } from '../core/types.js';
import { assessExitRisk } from '../core/engine.js';
import { buildPortfolio } from '../core/portfolio.js';
import { getOnchainTokensMulti, type CgTokenResponse } from './coingecko.js';
import { errorMessage } from './errors.js';
import { loadModel } from './model.js';
import { parseNumeric } from './normalize.js';
import { getTokenSnapshot, SOLANA_NETWORK } from './snapshot.js';
import { getSolBalance, getWalletTokenAccounts, SOL_MINT } from './solana.js';

/** CoinGecko's multi-token endpoint is documented at 30 addresses per call. */
const PRICE_CHUNK = 30;
/** Snapshotting is the expensive part: one CoinGecko call and two RPC reads per mint. */
const MAX_ASSESSED_MINTS = 6;
const ASSESS_CONCURRENCY = 6;
/** Answer inside the 30s brewkeg function cap: stop starting new assessments after this. */
const ASSESS_DEADLINE_MS = 25_000;

export interface WalletPortfolio {
  portfolio: PortfolioSummary;
  /** Mints that were priced but not snapshot-assessed because of the per-wallet cap. */
  unassessedMints: string[];
}

interface TokenMeta {
  price: number | null;
  symbol: string | null;
}

function metaFrom(responses: CgTokenResponse[]): Map<string, TokenMeta> {
  const meta = new Map<string, TokenMeta>();
  for (const response of responses) {
    const attributes = response.data?.attributes;
    if (!attributes || typeof attributes.address !== 'string') continue;
    meta.set(attributes.address, {
      price: parseNumeric(attributes.price_usd),
      symbol: typeof attributes.symbol === 'string' ? attributes.symbol : null,
    });
  }
  return meta;
}

async function fetchTokenMeta(mints: string[], problems: string[]): Promise<Map<string, TokenMeta>> {
  const meta = new Map<string, TokenMeta>();
  for (let offset = 0; offset < mints.length; offset += PRICE_CHUNK) {
    const chunk = mints.slice(offset, offset + PRICE_CHUNK);
    try {
      for (const [mint, entry] of metaFrom(await getOnchainTokensMulti(SOLANA_NETWORK, chunk))) {
        meta.set(mint, entry);
      }
    } catch (error) {
      problems.push(`${chunk.length} holdings could not be priced: ${errorMessage(error)}`);
    }
  }
  return meta;
}

async function mapLimit<T, R>(
  items: T[],
  limit: number,
  run: (item: T) => Promise<R>,
): Promise<R[]> {
  const results = new Array<R>(items.length);
  let next = 0;
  async function worker(): Promise<void> {
    while (next < items.length) {
      const index = next++;
      results[index] = await run(items[index]!);
    }
  }
  await Promise.all(Array.from({ length: Math.max(1, Math.min(limit, items.length)) }, worker));
  return results;
}

/**
 * Values every token the wallet holds, then runs each through the same exit-risk engine the
 * Check screen uses. Holdings include SPL tokens plus the wallet's native SOL balance.
 */
export async function getWalletPortfolio(
  wallet: string,
  options: { limitPct: number },
): Promise<WalletPortfolio> {
  const accounts = await getWalletTokenAccounts(wallet);
  const problems: string[] = [];

  // Native SOL is not a token account, so fetch it separately and treat wrapped SOL as a holding.
  try {
    const solBalance = await getSolBalance(wallet);
    if (solBalance > 0) {
      accounts.push({
        mint: SOL_MINT,
        amountBase: String(Math.round(solBalance * 1_000_000_000)),
        decimals: 9,
        uiAmount: solBalance,
        tokenProgram: 'native',
      });
    }
  } catch (error) {
    problems.push(`Native SOL balance unavailable: ${errorMessage(error)}`);
  }

  if (accounts.length > MAX_ASSESSED_MINTS) {
    problems.push(
      `This wallet holds ${accounts.length} tokens; only the ${MAX_ASSESSED_MINTS} largest by value are fully assessed.`,
    );
  }

  const meta = await fetchTokenMeta(
    accounts.map((account) => account.mint),
    problems,
  );

  const holdings: Holding[] = accounts.map((account) => {
    const entry = meta.get(account.mint);
    const price = entry?.price ?? null;
    return {
      mint: account.mint,
      // The mint prefix is a visible placeholder until CoinGecko supplies a ticker.
      symbol: entry?.symbol ?? account.mint.slice(0, 4),
      amount: account.uiAmount,
      valueUsd: price === null ? null : Math.round(price * account.uiAmount * 100) / 100,
    };
  });

  const worthMost = holdings
    .filter((holding) => holding.valueUsd !== null)
    .sort((a, b) => (b.valueUsd ?? 0) - (a.valueUsd ?? 0));
  const toAssess = worthMost.slice(0, MAX_ASSESSED_MINTS);
  const unassessed = worthMost.slice(MAX_ASSESSED_MINTS);

  if (unassessed.length > 0) {
    problems.push(
      `${unassessed.length} smaller holding${unassessed.length === 1 ? ' was' : 's were'} not assessed.`,
    );
  }

  const model = await loadModel();
  if (!model) {
    problems.push('The exit-cost model has not been calibrated yet, so no holding can be graded.');
  }

  const assessDeadline = Date.now() + ASSESS_DEADLINE_MS;
const risks = new Map<string, RiskResult>();
  const failures = new Map<string, string>();
  await mapLimit(toAssess, ASSESS_CONCURRENCY, async (holding) => {
if (Date.now() > assessDeadline) {
failures.set(holding.mint, 'assessment timed out — holdings still valued');
return;
}
    try {
      risks.set(
        holding.mint,
        assessExitRisk({
          snapshot: await getTokenSnapshot(holding.mint),
          sizeUsd: holding.valueUsd ?? 0,
          limitPct: options.limitPct,
          model,
        }),
      );
    } catch (error) {
      failures.set(holding.mint, errorMessage(error));
    }
  });

  for (const [mint, reason] of failures) {
    const symbol = meta.get(mint)?.symbol ?? mint.slice(0, 4);
    problems.push(`${symbol}: ${reason}`);
  }

  return {
    portfolio: buildPortfolio({ wallet, holdings, risks, problems }),
    unassessedMints: unassessed.map((holding) => holding.mint),
  };
}
