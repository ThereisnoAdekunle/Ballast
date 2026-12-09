/**
 * Phase 0 probe for the trending-pools endpoint. Prints the live response shape so the
 * trending rotation feature can be built on verified fields instead of assumed ones.
 * The API key is read from .env via data/env and is never printed.
 *
 * npx tsx scripts/trending-probe.ts
 */
import { env } from '../data/env.js';
import { fetchJson } from '../data/http.js';

const root = env.coingeckoPlan === 'demo' ? 'https://api.coingecko.com/api/v3' : 'https://pro-api.coingecko.com/api/v3';
const headers: Record<string, string> =
  env.coingeckoPlan === 'demo'
    ? { 'x-cg-demo-api-key': env.coingeckoApiKey ?? '' }
    : { 'x-cg-pro-api-key': env.coingeckoApiKey ?? '' };

const url = `${root}/onchain/networks/solana/trending_pools`;
console.log('GET', url, `(plan: ${env.coingeckoPlan})`);

const body = await fetchJson<{ data?: unknown[] }>(url, {
  headers,
  timeoutMs: 15_000,
  retries: 0,
});
const pools = body?.data ?? [];
console.log('pool count:', pools.length);
const first = pools[0] as
  | { id?: string; type?: string; attributes?: Record<string, unknown>; relationships?: unknown }
  | undefined;
if (first) {
  console.log('first pool id:', first.id);
  console.log('attribute keys:', Object.keys(first.attributes ?? {}));
  console.log('first attributes:', JSON.stringify(first.attributes, null, 2).slice(0, 3000));
  console.log('first relationships:', JSON.stringify(first.relationships, null, 2).slice(0, 1200));
} else {
  console.log('no pools returned; raw head:', JSON.stringify(body).slice(0, 500));
}