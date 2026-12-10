import type { PortfolioSummary, RiskResult, TokenSnapshot } from '@core/types';
import type { GuardDecision } from '@core/guard';

export interface SampleEntry {
  mint: string;
  symbol: string | null;
  recordedAt: string | null;
  file: string;
}

export interface Health {
  ok: boolean;
  mode: 'live' | 'demo';
  demoNote: string | null;
  samples: SampleEntry[];
  coingecko: { configured: boolean; plan: string };
  rpcHost: string;
  jupiter: { keyed: boolean };
  time: string;
}

export interface DemoStamp {
  recordedAt: string;
  note: string;
}

export type TokenResponse = TokenSnapshot & { demo?: DemoStamp };

export interface RiskResponse {
  assessment: RiskResult;
  snapshot: TokenSnapshot;
  demo: DemoStamp | null;
}

export interface WalletResponse {
  portfolio: PortfolioSummary;
  /** Held mints that were too many to assess in one pass, so they carry no risk result. */
  unassessedMints: string[];
}

/** One hop of the aggregated route Jupiter chose, as reported by Jupiter itself. */
export interface GuardRouteHop {
  dex: string | null;
  ammKey: string | null;
  percent: number | null;
}

export interface GuardQuote {
  inputMint: string;
  outputMint: string;
  sizeUsd: number;
  /** Cost implied by the live Jupiter route, in percent. Null when none was requested or it failed. */
  quoteCostPct: number | null;
  /** Per-DEX route Jupiter chose; null when the response carried no usable plan. */
  route?: GuardRouteHop[] | null;
  /** USDC out in base units (6 decimals); null when no quote was produced. */
  outAmount?: string | null;
  note: string | null;
  fetchedAt: string;
}

export interface GuardResponse {
  assessment: RiskResult;
  guard: GuardDecision;
  quote: GuardQuote;
  snapshot: TokenSnapshot;
  demo: DemoStamp | null;
}

interface ApiErrorBody {
  error?: string;
  detail?: string | null;
}

async function request<T>(url: string, signal?: AbortSignal, timeoutMs = 90_000): Promise<T> {
const timeout = new AbortController();
const timer = window.setTimeout(() => timeout.abort(), timeoutMs);
const combined = signal ? (typeof AbortSignal.any === 'function' ? AbortSignal.any([signal, timeout.signal]) : timeout.signal) : timeout.signal;
  let response: Response;
try {
response = await fetch(url, { signal: combined });
} catch (cause) {
if (timeout.signal.aborted && !(signal?.aborted ?? false)) {
throw new Error('Request timed out — the server took too long to answer.');
}
throw cause;
} finally {
window.clearTimeout(timer);
}
  if (!response.ok) {
    let body: ApiErrorBody = {};
    try {
      body = (await response.json()) as ApiErrorBody;
    } catch {
      // Non-JSON error body: fall through to the status line.
    }
    throw new Error([body.error ?? `HTTP ${response.status}`, body.detail].filter(Boolean).join(' — '));
  }
  return (await response.json()) as T;
}

export interface TrendingEntry {
  mint: string;
  symbol: string | null;
  /** Null when the trending response does not carry the field; shown as unavailable, never guessed. */
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
}

export interface TrendingResponse {
  mode: 'live' | 'demo';
  note: string | null;
  fetchedAt: string;
  entries: TrendingEntry[];
}

/** Mints the Check screen cycles through while the user is idle. */
export function getTrending(signal?: AbortSignal): Promise<TrendingResponse> {
  return request<TrendingResponse>('/api/trending', signal);
}

export function getHealth(signal?: AbortSignal): Promise<Health> {
  return request<Health>('/api/health', signal);
}

export function getRisk(
  mint: string,
  sizeUsd: number,
  limitPct: number,
  signal?: AbortSignal,
): Promise<RiskResponse> {
  const query = new URLSearchParams({ size: String(Math.round(sizeUsd)), limit: String(limitPct) });
  return request<RiskResponse>(`/api/risk/${encodeURIComponent(mint)}?${query}`, signal);
}

/**
 * Asks the guard for a decision on a swap of `sizeUsd` out of `mint`. Pass `confirmed` only after
 * the user has read the reason the server returned for a `confirm` action; the server re-evaluates
 * the same inputs and returns `allow` only because the confirmation was given.
 */
export interface CurvePoint { sizeUsd: number; fraction: number; exitCostPct: number | null; verdict: string; }
export interface CurveResponse { mint: string; liquidityUsd: number; limitPct: number; points: CurvePoint[]; demo: DemoStamp | null; }
export function getCurve(mint: string, limitPct: number, signal?: AbortSignal): Promise<CurveResponse> {
 return request<CurveResponse>(`/api/risk/${encodeURIComponent(mint)}/curve?limit=${limitPct}`, signal);
}
export function getGuard(
  mint: string,
  sizeUsd: number,
  limitPct: number,
  confirmed: boolean,
  signal?: AbortSignal,
): Promise<GuardResponse> {
  const query = new URLSearchParams({
    size: String(Math.round(sizeUsd)),
    limit: String(limitPct),
  });
  if (confirmed) query.set('confirmed', '1');
  return request<GuardResponse>(`/api/swap/guard/${encodeURIComponent(mint)}?${query}`, signal);
}

/** A swap the server built after the guard allowed it. `transaction` is base64 and unsigned. */
export interface BuiltSwap {
  assessment: RiskResult;
  guard: GuardDecision;
  quote: GuardQuote;
  order: {
    transaction: string;
    requestId: string;
    inputMint: string;
    outputMint: string;
    inAmount: string;
    outAmount: string;
    slippageBps: number;
  };
}

export interface ExecutedSwap {
  status?: string;
  signature?: string;
  error?: string;
  [field: string]: unknown;
}

/** Carries the HTTP status so callers can tell a refusal (409) from a failure (503). */
export class SwapRequestError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = 'SwapRequestError';
    this.status = status;
  }
}

async function postJson<T>(url: string, body: unknown): Promise<T> {
  const response = await fetch(url, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // Non-JSON body: the status line below is all we have.
  }
  if (!response.ok) {
    const error = payload as ApiErrorBody | null;
    throw new SwapRequestError(
      [error?.error ?? `HTTP ${response.status}`, error?.detail].filter(Boolean).join(' — '),
      response.status,
    );
  }
  return payload as T;
}

/**
 * Asks the server to build the exact transaction for this swap. It re-runs the guard on that
 * transaction's own quote, so a swap can still be refused here even when the check allowed it.
 */
export function prepareSwap(input: {
  mint: string;
  taker: string;
  sizeUsd: number;
  limitPct: number;
  confirmed: boolean;
}): Promise<BuiltSwap> {
  return postJson<BuiltSwap>('/api/swap/prepare', input);
}

/** Forwards the transaction the wallet signed. It is only valid for the wallet that signed it. */
export function executeSwap(signedTransaction: string, requestId: string): Promise<ExecutedSwap> {
  return postJson<ExecutedSwap>('/api/swap/execute', { signedTransaction, requestId });
}

/**
 * Cost basis derived by replaying the wallet's on-chain history for one mint. An estimate of
 * transfer flow — coverage fields say how much history was actually scanned.
 */
export interface OnchainBasisResponse {
 basisUsd: number | null;
 spentUsd: number | null;
 receivedUsd: number | null;
 avgCostPerBase: string | null;
 netTokenBase: string;
 scannedCount: number;
 unpricedCount: number;
 truncated: boolean;
 /** True when the scan ran out of its time budget before replaying every transaction. */
 partial: boolean;
 windowStartIso: string | null;
 asOfIso: string;
}

export function getOnchainBasis(
 wallet: string,
 mint: string,
 signal?: AbortSignal,
): Promise<OnchainBasisResponse> {
 return request<OnchainBasisResponse>(
 `/api/wallet/${encodeURIComponent(wallet)}/basis/${encodeURIComponent(mint)}`,
 signal,
 );
}

export function getWallet(
  wallet: string,
  limitPct: number,
  signal?: AbortSignal,
): Promise<WalletResponse> {
  const query = new URLSearchParams({ limit: String(limitPct) });
  return request<WalletResponse>(
    `/api/wallet/${encodeURIComponent(wallet)}?${query}`,
    signal,
  );
}
