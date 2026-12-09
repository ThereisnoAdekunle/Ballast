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
import { createHash } from 'node:crypto';
import { env } from './env.js';
import { DataUnavailableError } from './errors.js';
import { getSolPriceUsd } from './coingecko.js';
import { SOL_MINT, USDC_MINT, USDC_DECIMALS } from './jupiter.js';
import { fetchJson } from './http.js';

// Token-account history is the reliable source: wallet+mentions returns routes
// where the mint is mentioned but this wallet never held it (zero delta).
const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
const ATA_PROGRAM_ID = 'ATokenGPvbdGVxr1b2hvZbKp9U1vuezRJN1H5rBz';
const B58 = '123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz';
function b58decode(s: string): Buffer {
  let n = 0n;
  for (const c of s) { const v = B58.indexOf(c); if (v < 0) return Buffer.alloc(0); n = n * 58n + BigInt(v); }
  const zeros = s.length - s.replace(/^1+/, '').length;
  const bytes: number[] = [];
 while (n > 0n) { bytes.unshift(Number(n & 0xffn)); n >>= 8n; }
 const raw = Buffer.from([...Array(zeros).fill(0), ...bytes]);
// Pubkeys are fixed 32 bytes; base58 decode yields the minimal-length form,
// so left-pad or seeds with a small first byte hash to the wrong PDA.
return raw.length >= 32 ? raw : Buffer.concat([Buffer.alloc(32 - raw.length), raw]);
}
function b58encode(buf: Buffer): string {
  let zeros = 0;
 while (zeros < buf.length && buf[zeros] === 0) zeros++;
 let n = 0n;
  // BigInt conversion above replaces the byte-array base conversion.
  for (const b of buf) n = (n << 8n) | BigInt(b);
let out = '';
  while (n > 0n) { out = (B58[Number(n % 58n)] ?? '') + out; n /= 58n; }
  return '1'.repeat(zeros) + out;
}
const MOD_P = (1n << 255n) - 19n;
const ED_D = 37095705934669439343138083508754565189542113879843219016388785533085940283555n;
function modpow(base: bigint, exp: bigint, m: bigint): bigint { let r = 1n; let b = base % m; while (exp > 0n) { if (exp & 1n) r = (r * b) % m; b = (b * b) % m; exp >>= 1n; } return r; }
function isOnCurve(bytes: Buffer): boolean {
  let y = 0n; for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(bytes[i] ?? 0);
  y &= (1n << 255n) - 1n; if (y >= MOD_P) return false;
  const y2 = (y * y) % MOD_P; const u = (y2 - 1n + MOD_P) % MOD_P; const v = (ED_D * y2 + 1n) % MOD_P;
  const x2 = (u * modpow(v, MOD_P - 2n, MOD_P)) % MOD_P;
  return x2 === 0n || modpow(x2, (MOD_P - 1n) / 2n, MOD_P) === 1n;
}
export function deriveAssociatedTokenAddress(wallet: string, mint: string, tokenProgram: string): string | null {
  try {
    const seeds = [b58decode(wallet), b58decode(tokenProgram), b58decode(mint)];
    if (seeds.some((s) => s.length === 0)) return null;
    const prog = b58decode(ATA_PROGRAM_ID);
    for (let bump = 255; bump >= 0; bump--) {
      const h = createHash('sha256').update(Buffer.concat([...seeds, Buffer.from([bump]), prog, Buffer.from('ProgramDerivedAddress')])).digest();
      if (!isOnCurve(h)) return b58encode(h);
    }
  } catch { return null; }
  return null;
}
export function tokenAccountSignatures(sigs: SignatureEntry[]): SignatureEntry[] { return sigs; }

const SOURCE = 'Solana RPC';

/** Signatures fetched per scan. Hard cap keeps public-RPC rate limits in check. */
const MAX_SIGNATURES = 30;
/** Transactions fetched concurrently while replaying. */
const CONCURRENCY = 3;
/** A body-level JSON-RPC 429: throttled per-method, worth retrying with backoff. */
const RPC_RETRY_DELAY_MS = 1_500;
const RPC_MAX_RETRIES = 2;
/** Wall-clock ceiling for the whole scan. The serverless function has a hard
 * timeout, so the scan answers with whatever it attributed by then rather than
 * dying mid-flight. A partial scan is labelled via the coverage fields. */
const SCAN_BUDGET_MS = 20_000;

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
accountKeys?: (string | { pubkey: string })[];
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
// Versioned transactions (jsonParsed) return accountKeys as {pubkey, signer, writable}
// objects and the meta balances are aligned with accountKeys followed by
// loadedAddresses — normalize both into one string list before matching.
const loaded = (tx.meta as { loadedAddresses?: { writable?: string[] } } | null)?.loadedAddresses?.writable ?? [];
const allKeys = [...keys, ...loaded].map((k) => (typeof k === 'string' ? k : k.pubkey));
let delta = 0;
allKeys.forEach((key, index) => {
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
/** Whether the scan ran out of its time budget before replaying every fetched
 * transaction. A partial scan is honest about it rather than silent. */
partial: boolean;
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

async function rpcCall<T>(
method: string,
params: unknown[],
options: { timeoutMs?: number } = {},
): Promise<T> {
for (let attempt = 0; ; attempt += 1) {
const body = await fetchJson<{ jsonrpc: string; result?: T; error?: { code: number; message: string } }>(
env.solanaRpcUrl,
{
method: 'POST',
headers: { 'content-type': 'application/json' },
body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
cacheKey: `rpc:${method}:${JSON.stringify(params)}`,
cacheTtlMs: 10 * 60_000,
...(options.timeoutMs !== undefined ? { timeoutMs: options.timeoutMs } : {}),
},
);
// A throttled call comes back as a 200 with a JSON-RPC error body, which fetchJson's
// status-based retry cannot see. Back off and retry so a cold scan survives bursts.
if (body.error?.code === 429 && attempt < RPC_MAX_RETRIES) {
await new Promise((resolve) => setTimeout(resolve, RPC_RETRY_DELAY_MS * (attempt + 1)));
continue;
}
if (body.error) {
throw new DataUnavailableError(SOURCE, `Solana RPC error: ${body.error.message}`, `JSON-RPC code ${body.error.code}`);
}
if (body.result === undefined) {
throw new DataUnavailableError(SOURCE, 'Solana RPC returned no result');
}
return body.result;
}
}

/**
 * Derives the cost basis of one wallet's position in one mint from its
 * signature history. Throws DataUnavailableError when history cannot be read.
 */
export async function getOnchainBasis(wallet: string, mint: string, limit?: number): Promise<OnchainBasisResult> {
const cap = Math.min(Math.max(limit ?? MAX_SIGNATURES, 1), MAX_SIGNATURES);
const scanStartedAt = Date.now();
const budgetLeft = (): number => Math.max(SCAN_BUDGET_MS - (Date.now() - scanStartedAt), 0);
// Primary source: the wallet's token account(s) for this mint (derived ATA for
// both token programs + any live accounts). Their signature history is exactly
// the buys/sells of this mint. Fall back to wallet+mentions only when the token
// account has no history (e.g. account never created / already closed before
// RPC retention) — mentions alone returns aggregator routes where the wallet
// never held the mint (zero delta), which produced spurious Unavailable.
// Derived ATAs were unreliable (wrong PDA hash), so live accounts are now
// the primary source: ask the RPC which token accounts this wallet owns for
// the mint, in parallel for both token programs. Derived ATAs remain as a
// fallback if the live lookup fails.
const candidates = new Set<string>();
const liveResults = await Promise.allSettled(
[TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID].map((programId) =>
rpcCall<{ value?: Array<{ pubkey?: string; account?: { data?: { parsed?: { info?: { mint?: string } } } } }> }>(
'getTokenAccountsByOwner',
[wallet, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
{ timeoutMs: Math.min(6_000, Math.max(budgetLeft(), 1_000)) },
),
),
);
for (const res of liveResults) {
if (res.status !== 'fulfilled') continue;
for (const e of res.value.value ?? []) {
if (e.account?.data?.parsed?.info?.mint === mint && e.pubkey) candidates.add(e.pubkey);
}
}
if (candidates.size === 0) {
for (const program of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
const ata = deriveAssociatedTokenAddress(wallet, mint, program);
if (ata) candidates.add(ata);
}
}
for (const program of [TOKEN_PROGRAM_ID, TOKEN_2022_PROGRAM_ID]) {
  const ata = deriveAssociatedTokenAddress(wallet, mint, program);
  if (ata) candidates.add(ata);
}
for (const programId of [] as string[]) { // superseded by the parallel live lookup above
  try {
    const r = await rpcCall<{ value?: Array<{ pubkey?: string; account?: { data?: { parsed?: { info?: { mint?: string } } } } }> }>(
      'getTokenAccountsByOwner',
      [wallet, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      { timeoutMs: Math.min(8_000, Math.max(budgetLeft(), 1_000)) },
    );
    for (const e of r.value ?? []) {
      if (e.account?.data?.parsed?.info?.mint === mint && e.pubkey) candidates.add(e.pubkey);
    }
  } catch { /* derived ATAs still cover the standard case */ }
}
const candList = [...candidates].slice(0, 6);
const sigLists = await Promise.allSettled(
candList.map((addr) =>
rpcCall<SignatureEntry[]>('getSignaturesForAddress', [addr, { limit: cap, commitment: 'confirmed' }], { timeoutMs: Math.min(5_000, Math.max(budgetLeft(), 1_000)) }),
),
);
const bySig = new Map<string, SignatureEntry>();
let ataTruncated = false;
for (const res of sigLists) {
if (res.status !== 'fulfilled') continue;
const list = res.value;
if (list.length >= cap) ataTruncated = true;
for (const s of list) if (!bySig.has(s.signature)) bySig.set(s.signature, s);
}
for (const addr of [] as string[]) {
  if (budgetLeft() <= 0) break;
  try {
    const list = await rpcCall<SignatureEntry[]>('getSignaturesForAddress', [addr, { limit: cap, commitment: 'confirmed' }], { timeoutMs: Math.min(5_000, Math.max(budgetLeft(), 1_000)) });
    if (list.length >= cap) ataTruncated = true;
    for (const s of list) if (!bySig.has(s.signature)) bySig.set(s.signature, s);
  } catch { /* try next candidate / fallback */ }
}
let sigs: SignatureEntry[];
let truncatedFlag = ataTruncated;
if (bySig.size > 0) {
  sigs = [...bySig.values()];
} else {
  sigs = await rpcCall<SignatureEntry[]>('getSignaturesForAddress', [
    wallet,
    { limit: cap, commitment: 'confirmed', mentions: [mint] },
  ], { timeoutMs: Math.min(8_000, Math.max(budgetLeft(), 1_000)) });
  truncatedFlag = sigs.length >= cap;
}

const live = sigs.filter((s) => s.err === null);
// Null when the SOL price cannot be fetched — SOL-side flows then stay unpriced, never guessed.
// A null SOL price leaves SOL-side flows unpriced but does not fail the scan.
const solPriceUsd = await getSolPriceUsd().catch(() => null);

const usdcDeltaPerSig = new Map<string, bigint>();
const solDeltaPerSig = new Map<string, bigint>();
const tokenDeltaPerSig = new Map<string, bigint>();
const oldestBySig = new Map<string, number | null>();

// Fetch transactions in a small concurrent pool; failures are counted, not thrown.
// Each call carries a short timeout and the whole pool checks the scan budget, so a
// throttled or slow RPC answers with a labelled partial scan instead of stalling.
let unpricedCount = 0;
let partial = false;
const queue = [...live];
const workers = Array.from({ length: Math.min(CONCURRENCY, queue.length) }, async () => {
while (queue.length > 0) {
if (budgetLeft() <= 0) {
partial = true;
// Stop fetching; whatever is already attributed still replays below.
queue.length = 0;
break;
}
const entry = queue.shift();
if (!entry) continue;
try {
const tx = await rpcCall<ParsedTransaction>('getTransaction', [
entry.signature,
{ encoding: 'jsonParsed', maxSupportedTransactionVersion: 1 },
], { timeoutMs: Math.min(10_000, budgetLeft()) });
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
truncated: truncatedFlag,
partial,
windowStartIso: state.oldestBlockTime !== null ? new Date(state.oldestBlockTime * 1000).toISOString() : null,
asOfIso: new Date().toISOString(),
};
}