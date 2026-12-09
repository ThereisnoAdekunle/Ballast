import type { SourceName } from '../core/types.js';
import { env } from './env.js';
import { DataUnavailableError } from './errors.js';
import { fetchJson } from './http.js';

const SOURCE: SourceName = 'Jupiter';
const BASE = 'https://api.jup.ag/swap/v2';

export const SOL_MINT = 'So11111111111111111111111111111111111111112';
export const USDC_MINT = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const USDC_DECIMALS = 6;

export interface JupiterOrderResponse {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  otherAmountThreshold?: string;
  swapMode?: string;
  slippageBps?: number;
  /** Present in V2 responses; treated as optional because the field name is not guaranteed. */
  priceImpactPct?: string | number;
  router?: string;
  routePlan?: unknown[];
  [key: string]: unknown;
}

/**
 * Jupiter's keyless tier allows roughly 0.5 requests/second and the free key tier 1/s.
 * Every call goes through one queue so a page with several quotes cannot trip the limit.
 */
let chain: Promise<unknown> = Promise.resolve();
let lastCallAt = 0;

function minIntervalMs(): number {
  return env.jupiterApiKey ? 1_100 : 2_100;
}

async function throttled<T>(run: () => Promise<T>): Promise<T> {
  const scheduled = chain.then(async () => {
    const wait = lastCallAt + minIntervalMs() - Date.now();
    if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
    lastCallAt = Date.now();
    return run();
  });
  // Keep the queue alive regardless of individual failures.
  chain = scheduled.catch(() => undefined);
  return scheduled;
}

function headers(): Record<string, string> {
  return env.jupiterApiKey ? { 'x-api-key': env.jupiterApiKey } : {};
}

export interface QuoteRequest {
  inputMint: string;
  outputMint: string;
  /** Base units, as a decimal string. */
  amount: string;
  slippageBps?: number;
}

/**
 * A quote only — no `taker` is supplied, so Jupiter returns no transaction. The swap guard
 * adds `taker` through `buildOrder` when the user actually confirms.
 */
export async function getOrder(request: QuoteRequest): Promise<JupiterOrderResponse> {
  const url = new URL(`${BASE}/order`);
  url.searchParams.set('inputMint', request.inputMint);
  url.searchParams.set('outputMint', request.outputMint);
  url.searchParams.set('amount', request.amount);
  url.searchParams.set('slippageBps', String(request.slippageBps ?? 50));

  return throttled(async () => {
    let body: JupiterOrderResponse;
    try {
      // Quotes are deliberately not cached: an exit estimate that is minutes old is misleading.
      body = await fetchJson<JupiterOrderResponse>(url.toString(), {
        headers: headers(),
        retries: 1,
        timeoutMs: 20_000,
      });
    } catch (error) {
      throw new DataUnavailableError(
        SOURCE,
        'Jupiter could not quote this swap',
        error instanceof Error ? error.message : String(error),
      );
    }

    if (typeof body?.outAmount !== 'string' || typeof body?.inAmount !== 'string') {
      throw new DataUnavailableError(
        SOURCE,
        'Jupiter returned a quote without amounts',
        'The route may not exist for this pair, or the response shape changed.',
      );
    }
    return body;
  });
}

/**
 * Implied exit cost from a sell quote: 1 - (proceeds in USD) / (notional at spot).
 * Negative values are clamped to zero: quote rounding on tiny sizes can produce a
 * slightly better-than-spot number, which is noise rather than a negative cost.
 */
export function impliedExitCostPct(
  outAmountBase: string,
  sizeUsd: number,
  outputPriceUsd: number,
  outputDecimals: number,
): number | null {
  if (!Number.isFinite(sizeUsd) || sizeUsd <= 0) return null;
  const out = Number(outAmountBase) / 10 ** outputDecimals;
  if (!Number.isFinite(out) || out <= 0) return null;
  const outUsd = out * outputPriceUsd;
  if (!Number.isFinite(outUsd)) return null;
  return Math.max(0, (1 - outUsd / sizeUsd) * 100);
}

export function toBaseUnits(amount: number, decimals: number): string {
  if (!Number.isFinite(amount) || amount <= 0) return '0';
  return BigInt(Math.round(amount * 10 ** decimals)).toString();
}

export interface BuiltOrder extends JupiterOrderResponse {
/** Base64 serialized transaction. Only present when `taker` was supplied and the route is usable. */
transaction?: string;
requestId?: string;
error?: string;
errorCode?: number;
}

/**
 * The one call that produces a signable transaction. `taker` is the user's own public key, sent
 * from the browser after the swap guard allowed the swap; the server never holds a key, and the
 * transaction is only usable by whoever can sign for `taker`.
 */
export async function buildOrder(request: QuoteRequest & { taker: string }): Promise<BuiltOrder> {
const url = new URL(`${BASE}/order`);
url.searchParams.set('inputMint', request.inputMint);
url.searchParams.set('outputMint', request.outputMint);
url.searchParams.set('amount', request.amount);
url.searchParams.set('slippageBps', String(request.slippageBps ?? 50));
url.searchParams.set('taker', request.taker);

return throttled(async () => {
let body: BuiltOrder;
try {
body = await fetchJson<BuiltOrder>(url.toString(), {
headers: headers(),
retries: 1,
timeoutMs: 20_000,
});
} catch (error) {
throw new DataUnavailableError(
SOURCE,
'Jupiter could not build this swap',
error instanceof Error ? error.message : String(error),
);
}

if (typeof body?.transaction !== 'string' || body.transaction.length === 0) {
throw new DataUnavailableError(
SOURCE,
'Jupiter returned no transaction for this swap',
body?.error ?? 'The route may not be executable from this account, or the response shape changed.',
);
}
if (typeof body.requestId !== 'string' || body.requestId.length === 0) {
throw new DataUnavailableError(
SOURCE,
'Jupiter returned a transaction without a request id',
'Execute cannot match the signed transaction to its order without one.',
);
}
if (typeof body.outAmount !== 'string') {
throw new DataUnavailableError(SOURCE, 'Jupiter returned a build without an output amount');
}
return body;
});
}

export interface ExecuteResult {
status?: string;
signature?: string;
code?: number;
error?: string;
[field: string]: unknown;
}

/**
 * Forwards a transaction the user has already signed. Deliberately not retried: a timed-out
 * execute may still have reached the network, and resubmitting it would be a second swap.
 */
export async function executeOrder(
signedTransaction: string,
requestId: string,
): Promise<ExecuteResult> {
let response: Response;
try {
response = await fetch(`${BASE}/execute`, {
method: 'POST',
headers: { 'content-type': 'application/json', ...headers() },
body: JSON.stringify({ signedTransaction, requestId }),
signal: AbortSignal.timeout(60_000),
});
} catch (error) {
throw new DataUnavailableError(
SOURCE,
'Jupiter could not be reached to send the signed swap',
error instanceof Error ? error.message : String(error),
);
}

let body: ExecuteResult;
try {
body = (await response.json()) as ExecuteResult;
} catch {
throw new DataUnavailableError(SOURCE, 'Jupiter returned a response that was not JSON');
}

if (!response.ok) {
throw new DataUnavailableError(
SOURCE,
'Jupiter rejected the signed swap',
body.error ?? `HTTP ${response.status}`,
);
}
return body;
}
