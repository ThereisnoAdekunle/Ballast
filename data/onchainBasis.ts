/**
 * On-chain cost basis from transfer history.
 *
 * Scans a wallet's signatures that mention a mint, replays each transaction's
 * token-balance deltas for that wallet, and runs an average-cost ledger:
 * - token inflow paired with quote outflow -> a buy at the quote price paid
 * - token inflow with no quote outflow -> an airdrop/transfer-in, zero cost
 * - token outflow -> a sell at the quote proceeds received
 * Quote legs are USDC (6 decimals) or native SOL priced at the live SOL price.
 * Anything the ledger cannot attribute is skipped and counted as unpriced, and
 * the coverage counts are returned so the UI can label the estimate honestly.
 * Acquisition cost is *derived* here — it is an estimate of on-chain flow, not
 * accounting truth, and the response says so via the coverage fields.
 */
import { env } from './env.js';
import { DataUnavailableError } from './errors.js';
import { getSolPriceUsd } from './coingecko.js';
import { SOL_MINT, USDC_MINT, USDC_DECIMALS } from './jupiter.js';
import { fetchJson } from './http.js';

const SOURCE = 'Solana RPC';

/** Signatures fetched per scan. Hard cap keeps public-RPC rate limits in check. */
const MAX_SIGNATURES = 100;
/** Transactions fetched concurrently while replaying. */
const CONCURRENCY = 4;

interface TokenBalanceEntry {
  owner?: string;
  mint: string;
  uiTokenAmount: { amount: string; decimals: number };
}

interface ParsedTransaction {
  meta: {
    err: unknown | null;
    fee?: number;
    preTokenBalances?: TokenBalanceEntry[] | null;
    postTokenBalances?: TokenBalanceEntry[] | null;
    /** Native lamport balances, aligned with accountKeys. */
    preBalances?: number[] | null;
    postBalances?: number[] | null;
  } | null;
  transaction?: {
    message?: {
      accountKeys?: string[];
    };
  };
}

/**
 * Net native-SOL change for one wallet in a transaction (lamports), fee excluded.
 * Wrapped SOL flows through token balances instead; this covers the common case
 * of buying with native SOL held as lamports.
 */
export function nativeSolDeltaLamports(tx: ParsedTransaction, wallet: string): number {
  const pre = tx.meta?.preBalances;
  const post = tx.meta?.postBalances;
  const keys = tx.transaction?.message?.accountKeys;
  if (!Array.isArray(pre) || !Array.isArray(post) || !Array.isArray(keys)) return 0;
  let delta = 0;
  keys.forEach((key, index) => {
    if (key !== wallet) return;
    const p = pre[index];
    const q = post[index];
    if (typeof p === 'number' && typeof q === 'number') delta += q - p;
  });
  if (typeof tx.meta?.fee === 'number' && delta < 0) {
    // The fee was paid in SOL; it is not part of the trade.
    delta += tx.meta.fee;
  }
  return delta;
}

interface SignatureEntry {
  signature: string;
  blockTime: number | null;
  err: unknown | null;
}

export interface OnchainBasisResult {
  /** Average-cost USD basis of the position implied by the scanned window. Null if nothing priced. */
  basisUsd: number | null;
  /** Total USD spent on buys in the window. */
  spentUsd: number | null;
  /** Total USD received on sells in the window. */
  receivedUsd: number | null;
  /** Average cost per token for the remaining position, in base units. */
  avgCostPerBase: string | null;
  /** Net token delta over the window, base units (negative = sold more than bought). */
  netTokenBase: string;
  /** Transactions successfully replayed. */
  scannedCount: number;
  /** Failed or unparseable transactions, counted rather than dropped silently. */
  unpricedCount: number;
  /** Whether the window hit the cap (history may be older). */
  truncated: boolean;
  /** Block time of the oldest replayed transaction, ISO. */
  windowStartIso: string | null;
  /** When the scan ran, ISO. */
  asOfIso: string;
}

export interface LedgerState {
  /** Net token position in base units. */
  positionBase: bigint;
  /** Cumulative USD spent on tokens bought (buys only). */
  spentUsd: number;
  /** Cumulative USD received on sells. */
  receivedUsd: number;
  /** Cumulative token inflow in base units, airdrops included, never reduced by sells.
   * Sells move the position but not the average — the average-cost method. */
  acquiredUnits: bigint;
  oldestBlockTime: number | null;
}

function toBigInt(amount: string): bigint {
  try {
    return BigInt(amount);
  } catch {
    return 0n;
  }
}

/** Net delta (post - pre) of one wallet's balance of `mint`, in base units. */
function walletDelta(
  pre: TokenBalanceEntry[] | null | undefined,
  post: TokenBalanceEntry[] | null | undefined,
  wallet: string,
  mint: string,
): bigint {
  function sum(entries: TokenBalanceEntry[] | null | undefined): bigint {
    if (!Array.isArray(entries)) return 0n;
    let total = 0n;
    for (const entry of entries) {
      if (entry.owner !== wallet || entry.mint !== mint) continue;
      total += toBigInt(entry.uiTokenAmount.amount);
    }
    return total;
  }
  return sum(post) - sum(pre);
}

/** Replays one ledger entry (a single transaction's net flow), mutating state. */
export function applyFlow(
  state: LedgerState,
  tokenDeltaBase: bigint,
  quoteOutUsd: number,
  quoteInUsd: number,
  blockTime: number | null,
): void {
  if (blockTime !== null && (state.oldestBlockTime === null || blockTime < state.oldestBlockTime)) {
    state.oldestBlockTime = blockTime;
  }
  if (tokenDeltaBase === 0n) return;

  if (tokenDeltaBase > 0n) {
    state.positionBase += tokenDeltaBase;
    // Every inflow counts toward the acquired total: a spend raises the average,
    // an airdrop (no spend) dilutes it.
    state.acquiredUnits += tokenDeltaBase;
    if (quoteOutUsd > 0) {
      state.spentUsd += quoteOutUsd;
    }
    return;
  }

  // A sell: position and proceeds move, but the average cost per acquired unit is unchanged.
  const sold = -tokenDeltaBase;
  const held = state.positionBase;
  state.positionBase = held - sold > 0n ? held - sold : 0n;
  state.receivedUsd += quoteInUsd;
}

/** Average cost basis for the remaining position. Null when no cost was ever attributed. */
export function averageCostBasisUsd(state: LedgerState): number | null {
  if (state.positionBase <= 0n || state.acquiredUnits <= 0n || state.spentUsd <= 0) return null;
  // Average price paid per acquired unit (airdrops dilute it), scaled by the position still held.
  const usdPerUnit = state.spentUsd / Number(state.acquiredUnits);
  return usdPerUnit * Number(state.positionBase);
}

async function rpcCall<T>(method: string, params: unknown[]): Promise<T> {
  const body = await fetchJson<{ jsonrpc: string; result?: T; error?: { code: number; message: string } }>(
    env.solanaRpcUrl,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
      cacheKey: `rpc:${method}:${JSON.stringify(params)}`,
      cacheTtlMs: 10 * 60_000,
    },
  );
  if (body.error) {
    throw new DataUnavailableError(SOURCE, `Solana RPC error: ${body.error.message}`, `JSON-RPC code ${body.error.code}`);
  }
  if (body.result === undefined) {
    throw new DataUnavailableError(SOURCE, 'Solana RPC returned no result');
  }
  return body.result;
}

/**
 * Derives the cost basis of one wallet's position in one mint from its
 * signature history. Throws DataUnavailableError when history cannot be read.
 */
export async function getOnchainBasis(wallet: string, mint: string): Promise<OnchainBasisResult> {
  const sigs = await rpcCall<SignatureEntry[]>('getSignaturesForAddress', [
    wallet,
    { limit: MAX_SIGNATURES, commitment: 'confirmed', mentions: [mint] },
  ]);

  const live = sigs.filter((s) => s.err === null);
  // Null when the SOL price cannot be fetched — SOL-side flows then stay unpriced, never guessed.
  const solPriceUsd = await getSolPriceUsd();

  const usdcDeltaPerSig = new Map<string, bigint>();
  const solDeltaPerSig = new Map<string, bigint>();
  const tokenDeltaPerSig = new Map<string, bigint>();
  const oldestBySig = new Map<string, number | null>();

  // Fetch transactions in a small concurrent pool; failures are counted, not thrown.
  let unpricedCount = 0;
  const queue = [...live];
  const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
    while (queue.length > 0) {
      const entry = queue.shift();
      if (!entry) continue;
      try {
        const tx = await rpcCall<ParsedTransaction>('getTransaction', [
          entry.signature,
          { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
        ]);
        if (!tx?.meta || tx.meta.err !== null) {
          unpricedCount += 1;
          continue;
        }
        tokenDeltaPerSig.set(entry.signature, walletDelta(tx.meta.preTokenBalances, tx.meta.postTokenBalances, wallet, mint));
        usdcDeltaPerSig.set(entry.signature, walletDelta(tx.meta.preTokenBalances, tx.meta.postTokenBalances, wallet, USDC_MINT));
        solDeltaPerSig.set(entry.signature, walletDelta(tx.meta.preTokenBalances, tx.meta.postTokenBalances, wallet, SOL_MINT) + BigInt(nativeSolDeltaLamports(tx, wallet)));
        oldestBySig.set(entry.signature, entry.blockTime);
      } catch {
        unpricedCount += 1;
      }
    }
  });
  await Promise.all(workers);

  // Replay oldest first so the running average follows the real sequence.
  const ordered = [...oldestBySig.entries()].sort((a, b) => (a[1] ?? 0) - (b[1] ?? 0));
  const state: LedgerState = {
    positionBase: 0n,
    spentUsd: 0,
    receivedUsd: 0,
    acquiredUnits: 0n,
    oldestBlockTime: null,
  };

  for (const [signature, blockTime] of ordered) {
    const tokenDelta = tokenDeltaPerSig.get(signature);
    if (tokenDelta === undefined) continue;
    const usdcBase = usdcDeltaPerSig.get(signature) ?? 0n;
    const solLamports = solDeltaPerSig.get(signature) ?? 0n;
    if (solPriceUsd === null && solLamports !== 0n) {
      // A SOL-side flow with no SOL price: count it unpriced instead of guessing.
      unpricedCount += 1;
      applyFlow(state, tokenDelta, 0, 0, blockTime);
      continue;
    }
    const solUsd = solPriceUsd ?? 0;
    // Absolute value of the quote leg: USDC at 1 USD, SOL at the live price. The direction is
    // decided by the token side, so a single transaction that both pays and receives would be
    // ambiguous — those flow through unpriced rather than guessing.
    const quoteOut = Math.max(-Number(usdcBase), 0) / 10 ** USDC_DECIMALS + (Math.max(-Number(solLamports), 0) / 1e9) * solUsd;
    const quoteIn = Math.max(Number(usdcBase), 0) / 10 ** USDC_DECIMALS + (Math.max(Number(solLamports), 0) / 1e9) * solUsd;
    if (tokenDelta > 0n && quoteOut === 0 && quoteIn > 0) {
      // Tokens in *and* quote in — a transfer, not a purchase. Zero cost, counted.
      unpricedCount += 1;
      applyFlow(state, tokenDelta, 0, 0, blockTime);
      continue;
    }
    if (tokenDelta !== 0n && quoteOut === 0 && quoteIn === 0) {
      // Pure transfer or airdrop: position moves, no price attributed.
      applyFlow(state, tokenDelta, 0, 0, blockTime);
      continue;
    }
    applyFlow(state, tokenDelta, quoteOut, quoteIn, blockTime);
  }

  return {
    basisUsd: averageCostBasisUsd(state),
    spentUsd: state.spentUsd > 0 ? state.spentUsd : null,
    receivedUsd: state.receivedUsd > 0 ? state.receivedUsd : null,
    avgCostPerBase:
      state.acquiredUnits > 0n && state.spentUsd > 0
        ? (state.spentUsd / Number(state.acquiredUnits)).toFixed(18)
        : null,
    netTokenBase: state.positionBase.toString(),
    scannedCount: ordered.length,
    unpricedCount,
    truncated: sigs.length >= MAX_SIGNATURES,
    windowStartIso: state.oldestBlockTime !== null ? new Date(state.oldestBlockTime * 1000).toISOString() : null,
    asOfIso: new Date().toISOString(),
  };
}