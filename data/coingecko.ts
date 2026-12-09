import type { SourceName } from '../core/types.js';
import { env } from './env.js';
import { ConfigError, DataUnavailableError, HttpError } from './errors.js';
import { fetchJson } from './http.js';

const SOURCE: SourceName = 'CoinGecko';
const PRO_ROOT = 'https://pro-api.coingecko.com/api/v3';
const DEMO_ROOT = 'https://api.coingecko.com/api/v3';

export interface CgPoolAttributes {
  address: string;
  name: string;
  pool_name?: string;
  pool_created_at: string;
  base_token_price_usd: string | null;
  quote_token_price_usd: string | null;
  reserve_in_usd: string | null;
  volume_usd?: Record<string, string>;
  token_price_usd?: string | null;
  [key: string]: unknown;
}

export interface CgTokenAttributes {
  address: string;
  name: string;
  symbol: string;
  decimals: number;
  coingecko_coin_id: string | null;
  image_url: string | null;
  price_usd: string | null;
  total_supply: string;
  total_reserve_in_usd: string;
  market_cap_usd: string | null;
  volume_usd?: Record<string, string>;
  [key: string]: unknown;
}

interface CgRelationship {
  data?: { id?: string; type?: string };
}

export interface CgIncludedPool {
  id: string;
  type: string;
  attributes: CgPoolAttributes;
  relationships?: {
    base_token?: CgRelationship;
    quote_token?: CgRelationship;
    dex?: CgRelationship;
  };
}

export interface CgTokenResponse {
  data: {
    id: string;
    type: string;
    attributes: CgTokenAttributes;
    relationships?: { top_pools?: { data?: Array<{ id: string; type: string }> } };
  };
  included?: CgIncludedPool[];
}

export interface CgHolderEntry {
  rank: number;
  address: string;
  label: string | null;
  amount: string;
  percentage: string;
  value: string;
}

export interface CgTopHoldersResponse {
  data: {
    id: string;
    type: string;
    attributes: { last_updated_at: string; holders: CgHolderEntry[] };
  };
}

function root(): string {
  return env.coingeckoPlan === 'demo' ? DEMO_ROOT : PRO_ROOT;
}

function authHeaders(): Record<string, string> {
  if (!env.coingeckoApiKey) {
    throw new ConfigError(
      'COINGECKO_API_KEY is not set. Add it to .env (see .env.example); it is required for live CoinGecko data.',
    );
  }
  return env.coingeckoPlan === 'demo'
    ? { 'x-cg-demo-api-key': env.coingeckoApiKey }
    : { 'x-cg-pro-api-key': env.coingeckoApiKey };
}

function record(value: unknown): Record<string, unknown> | null {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : null;
}

function isTokenResponse(value: unknown): value is CgTokenResponse {
  const body = record(value);
  const data = record(body?.data);
  const attributes = record(data?.attributes);
  return Boolean(
    attributes &&
      typeof attributes.address === 'string' &&
      typeof attributes.symbol === 'string' &&
      typeof attributes.name === 'string',
  );
}

/**
 * One call returns the token, its top pools (liquidity, volume, creation time) and optional
 * composition. This is the backbone of the Check screen.
 */
export async function getOnchainToken(
  network: string,
  address: string,
): Promise<CgTokenResponse> {
  const url = new URL(`${root()}/onchain/networks/${network}/tokens/${address}`);
  url.searchParams.set('include', 'top_pools');
  url.searchParams.set('include_composition', 'true');

  let body: unknown;
  try {
    body = await fetchJson<unknown>(url.toString(), {
      headers: authHeaders(),
      cacheKey: `cg:token:${network}:${address}`,
      cacheTtlMs: 60_000,
    });
  } catch (error) {
    throw toUnavailable(error);
  }

  if (!isTokenResponse(body)) {
    throw new DataUnavailableError(
      SOURCE,
      'CoinGecko returned an unexpected token response',
      'Missing data.attributes.{address,symbol,name}. The response shape may have changed; re-run the probe and update data/coingecko.ts.',
    );
  }
  return body;
}

/** Batch token lookup for the wallet dashboard. Callers should chunk to 30 addresses. */
export async function getOnchainTokensMulti(
  network: string,
  addresses: string[],
): Promise<CgTokenResponse[]> {
  if (addresses.length === 0) return [];
  const joined = addresses.map(encodeURIComponent).join(',');
  const url = `${root()}/onchain/networks/${network}/tokens/multi/${joined}`;
  try {
    const body = await fetchJson<{ data?: unknown[]; included?: CgIncludedPool[] }>(url, {
      headers: authHeaders(),
      cacheKey: `cg:multi:${network}:${addresses.join(',')}`,
      cacheTtlMs: 60_000,
    });
    const items = Array.isArray(body?.data) ? body.data : [];
    return items.map((item) => ({ data: item as CgTokenResponse['data'], included: body.included }));
  } catch (error) {
    throw toUnavailable(error);
  }
}

/**
 * Analyst+ endpoint. The UI treats holder concentration as unavailable on lower plans rather
 * than substituting a different vendor. Solana RPC is the fallback source for this signal.
 */
export async function getTopHolders(
  network: string,
  address: string,
  holders = 10,
): Promise<CgTopHoldersResponse> {
  const url = new URL(`${root()}/onchain/networks/${network}/tokens/${address}/top_holders`);
  url.searchParams.set('holders', String(holders));
  try {
    return await fetchJson<CgTopHoldersResponse>(url.toString(), {
      headers: authHeaders(),
      cacheKey: `cg:holders:${network}:${address}:${holders}`,
      cacheTtlMs: 300_000,
    });
  } catch (error) {
    throw toUnavailable(error);
  }
}

export async function getSolPriceUsd(): Promise<number | null> {
  const url = new URL(`${root()}/simple/price`);
  url.searchParams.set('ids', 'solana');
  url.searchParams.set('vs_currencies', 'usd');
  try {
    const body = await fetchJson<{ solana?: { usd?: number } }>(url.toString(), {
      headers: authHeaders(),
      cacheKey: 'cg:sol-price',
      cacheTtlMs: 60_000,
    });
    const price = body.solana?.usd;
    return typeof price === 'number' && Number.isFinite(price) ? price : null;
  } catch (error) {
    throw toUnavailable(error);
  }
}

export interface TrendingPool {
  /** Base-token mint. Null when the response does not identify it; the caller drops such pools. */
  mint: string | null;
  symbol: string | null;
  name: string | null;
  volume24hUsd: number | null;
  buys24h: number | null;
  sells24h: number | null;
}

function numericField(value: unknown): number | null {
  const parsed = typeof value === 'string' ? Number(value) : typeof value === 'number' ? value : Number.NaN;
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
}

/**
 * Defensive mapping: every field that the response does not carry stays null, so callers can
 * drop the signal instead of guessing. Verified by scripts/trending-probe.ts against a live
 * response; re-run the probe if this mapping starts producing nulls.
 */
function toTrendingPool(item: unknown, network: string): TrendingPool | null {
  const rec = record(item);
  const attributes = record(rec?.attributes);
  if (!attributes) return null;
  const relData = record(record(record(rec?.relationships)?.base_token)?.data);
  const id = typeof relData?.id === 'string' ? relData.id : '';
  const mint = id.startsWith(`${network}_`) ? id.slice(network.length + 1) : null;
  if (!mint) return null; // A pool whose base token we cannot resolve cannot be checked; drop it.
  const volumes = record(attributes.volume_usd);
  const tx24 = record(record(attributes.transactions)?.h24);
  return {
    mint,
    symbol: typeof attributes.symbol === 'string' ? attributes.symbol : null,
    name: typeof attributes.name === 'string' ? attributes.name : null,
    volume24hUsd: numericField(volumes?.h24),
    buys24h: numericField(tx24?.buys),
    sells24h: numericField(tx24?.sells),
  };
}

/**
 * Trending DEX pools on a network, in the order CoinGecko returns them (already ranked by
 * trending activity). Sell pressure is only present when the response carries 24h transaction
 * counts; otherwise those fields are null and the signal is dropped downstream.
 */
export async function getTrendingPools(network: string): Promise<TrendingPool[]> {
  const url = `${root()}/onchain/networks/${network}/trending_pools`;
  let body: unknown;
  try {
    body = await fetchJson<unknown>(url, {
      headers: authHeaders(),
      cacheKey: `cg:trending:${network}`,
      cacheTtlMs: 60_000,
    });
  } catch (error) {
    throw toUnavailable(error);
  }

  const items = record(body)?.data;
  if (!Array.isArray(items)) {
    throw new DataUnavailableError(
      SOURCE,
      'CoinGecko returned an unexpected trending response',
      'Missing data[]. The response shape may have changed; re-run scripts/trending-probe.ts and update data/coingecko.ts.',
    );
  }
  return items
    .map((item) => toTrendingPool(item, network))
    .filter((pool): pool is TrendingPool => pool !== null);
}

function toUnavailable(error: unknown): Error {
  if (error instanceof ConfigError) return error;
  if (error instanceof HttpError) {
    if (error.status === 401 || error.status === 403) {
      return new DataUnavailableError(
        SOURCE,
        'CoinGecko rejected the API key',
        'Check COINGECKO_API_KEY and COINGECKO_PLAN. A demo key needs the demo root; an Analyst key needs the pro root.',
      );
    }
    if (error.status === 429) {
      return new DataUnavailableError(
        SOURCE,
        'CoinGecko rate limit reached',
        'Wait a minute, or reduce calls per check. The dashboard must cache and batch.',
      );
    }
    if (error.status === 404) {
      return new DataUnavailableError(
        SOURCE,
        'CoinGecko does not track this token',
        'The mint is not indexed by GeckoTerminal. The verdict cannot be computed from this source.',
      );
    }
  }
  return error instanceof Error ? error : new Error(String(error));
}
