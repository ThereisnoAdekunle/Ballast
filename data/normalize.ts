import type {
  HolderShare,
  PoolRef,
  Sourced,
  TokenSnapshot,
} from '../core/types.js';
import type { CgIncludedPool, CgPoolAttributes, CgTokenResponse } from './coingecko.js';
import type { LargestAccount, MintInfo } from './solana.js';

export function parseNumeric(value: unknown): number | null {
  if (typeof value === 'number') return Number.isFinite(value) ? value : null;
  if (typeof value !== 'string' || value.trim() === '') return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

export function positiveOrNull(value: number | null): number | null {
  return value !== null && value > 0 ? value : null;
}

export function sourced<T>(
  value: T | null,
  source: Sourced<T>['source'],
  fetchedAt: string,
  note?: string,
): Sourced<T> {
  const out: Sourced<T> = { value, source, fetchedAt };
  if (note) out.note = note;
  return out;
}

/** GeckoTerminal ids are network-prefixed (`solana_<mint>`); native SOL uses `solana`. */
export function stripNetworkPrefix(id: string, network: string): string {
  const prefix = `${network}_`;
  return id.startsWith(prefix) ? id.slice(prefix.length) : id;
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function asMint(id: string | undefined, network: string): string | null {
  if (!id) return null;
  const stripped = stripNetworkPrefix(id, network);
  return BASE58.test(stripped) ? stripped : null;
}

export function poolAgeDays(createdAt: string, now: number = Date.now()): number | null {
  const created = Date.parse(createdAt);
  if (!Number.isFinite(created)) return null;
  return Math.max(0, (now - created) / 86_400_000);
}

function poolVolume24h(attributes: CgPoolAttributes): number | null {
  return positiveOrNull(parseNumeric(attributes.volume_usd?.h24));
}

function poolReserve(attributes: CgPoolAttributes): number | null {
  return positiveOrNull(parseNumeric(attributes.reserve_in_usd));
}

/**
 * The deepest pool by USD reserves, preferring pools whose base token is the checked token.
 * If CoinGecko lists no usable pool, there is no liquidity figure and the caller must say so.
 */
export function selectPrimaryPool(
  pools: CgIncludedPool[],
  tokenId: string,
  network: string,
): CgIncludedPool | null {
  const usable = pools.filter(
    (pool) => pool.type === 'pool' && poolReserve(pool.attributes) !== null,
  );
  if (usable.length === 0) return null;

  const mint = asMint(tokenId, network);
  const baseIsToken = (pool: CgIncludedPool): boolean =>
    mint !== null && asMint(pool.relationships?.base_token?.data?.id, network) === mint;

  const candidates = usable.filter(baseIsToken);
  const pool = (candidates.length > 0 ? candidates : usable).sort(
    (a, b) => (poolReserve(b.attributes) ?? 0) - (poolReserve(a.attributes) ?? 0),
  )[0];

  return pool ?? null;
}

export function toPoolRef(
  pool: CgIncludedPool,
  network: string,
  fetchedAt: string,
): Sourced<PoolRef> {
  const quoteTokenMint = asMint(pool.relationships?.quote_token?.data?.id, network);
  const quotePrice = positiveOrNull(parseNumeric(pool.attributes.quote_token_price_usd));
  const reserve = poolReserve(pool.attributes);
  const created = Date.parse(pool.attributes.pool_created_at);

  const value: PoolRef = {
    address: pool.attributes.address,
    dex: pool.relationships?.dex?.data?.id ?? 'unknown',
    reserveUsd: reserve ?? 0,
    volume24hUsd: poolVolume24h(pool.attributes),
    createdAt: Number.isFinite(created)
      ? new Date(created).toISOString()
      : new Date(0).toISOString(),
    quoteTokenMint: quoteTokenMint ?? '',
    quoteTokenPriceUsd: quotePrice,
  };

  const notes: string[] = [];
  if (!quoteTokenMint) notes.push('quote token mint not exposed by CoinGecko; output priced from its USD quote price');
  if (!Number.isFinite(created)) notes.push('pool creation time unavailable');
  if (reserve === null) notes.push('reserve in USD unavailable');

  return sourced(value, 'CoinGecko', fetchedAt, notes.join('; ') || undefined);
}

export interface HolderConcentration {
  pct: number | null;
  shares: HolderShare[];
  note: string;
}

/**
 * Top-20 token accounts as a share of supply. Token accounts include pool vaults and exchange
 * custody, so this is concentration of accounts, not of beneficial owners — the note says so
 * and the UI shows it. Supply must be in UI units for the percentage to mean anything.
 */
export function holderConcentration(
  accounts: LargestAccount[],
  supplyUi: number | null,
): HolderConcentration {
  const note =
    'Largest token accounts, including pool vaults — concentration of accounts, not of beneficial owners.';

  if (!supplyUi || supplyUi <= 0) {
    return { pct: null, shares: [], note: 'Supply unavailable, so holder shares cannot be computed.' };
  }

  const shares: HolderShare[] = accounts
    .filter((account): account is LargestAccount & { uiAmount: number } =>
      account.uiAmount !== null && account.uiAmount > 0,
    )
    .map((account) => ({ address: account.address, pct: (account.uiAmount / supplyUi) * 100 }));

  if (shares.length === 0) {
    return { pct: null, shares: [], note: 'No holder balances returned by the RPC.' };
  }

  const top10 = shares.slice(0, 10).reduce((sum, share) => sum + share.pct, 0);
  return { pct: top10, shares: shares.slice(0, 10), note };
}

export interface AssembleInput {
  mint: string;
  network: string;
  cg: CgTokenResponse;
  mintInfo: MintInfo | null;
  largest: LargestAccount[] | null;
  cgFetchedAt: string;
  rpcFetchedAt: string;
}

export function buildSnapshot(input: AssembleInput): TokenSnapshot {
  const { mint, network, cg, mintInfo, largest, cgFetchedAt, rpcFetchedAt } = input;
  const attributes = cg.data.attributes;
  const problems: string[] = [];

  const decimals = parseNumeric(attributes.decimals);
  const rawSupply =
    mintInfo && Number.isFinite(mintInfo.decimals)
      ? Number(mintInfo.supply) / 10 ** mintInfo.decimals
      : parseNumeric(attributes.total_supply);
  const supplyUi =
    rawSupply !== null && Number.isFinite(rawSupply) && rawSupply > 0 ? rawSupply : null;

  const primary = selectPrimaryPool(cg.included ?? [], cg.data.id, network);
  const poolRef = primary ? toPoolRef(primary, network, cgFetchedAt) : null;

  const liquidity = primary ? poolReserve(primary.attributes) : null;
  if (liquidity === null) {
    problems.push('No pool with USD reserves was returned by CoinGecko; exit cost cannot be modelled.');
  }

  const volume =
    (primary ? poolVolume24h(primary.attributes) : null) ??
    positiveOrNull(parseNumeric(attributes.volume_usd?.h24));

  const age = primary ? poolAgeDays(primary.attributes.pool_created_at) : null;
  if (age === null) problems.push('Pool age unavailable.');

  const price = positiveOrNull(parseNumeric(attributes.price_usd));
  if (price === null) problems.push('CoinGecko did not return a USD price for this token.');

  if (!mintInfo) problems.push('Mint account unavailable from Solana RPC.');

  let holders: HolderConcentration = {
    pct: null,
    shares: [],
    note: 'Holder data unavailable.',
  };
  if (largest) {
    holders = holderConcentration(largest, supplyUi);
    if (holders.pct === null) problems.push(holders.note);
  } else {
    problems.push('Top holder accounts unavailable from Solana RPC.');
  }

  const coingeckoId = attributes.coingecko_coin_id;
  const poolCount = (cg.included ?? []).filter((pool) => pool.type === 'pool').length;

  const snapshot: TokenSnapshot = {
    mint,
    network,
    symbol: sourced(attributes.symbol || null, 'CoinGecko', cgFetchedAt),
    name: sourced(attributes.name || null, 'CoinGecko', cgFetchedAt),
    decimals: sourced(
      decimals,
      mintInfo ? 'Solana RPC' : 'CoinGecko',
      mintInfo ? rpcFetchedAt : cgFetchedAt,
    ),
    priceUsd: sourced(price, 'CoinGecko', cgFetchedAt),
    supply: mintInfo
      ? sourced(supplyUi, 'Solana RPC', rpcFetchedAt)
      : sourced(supplyUi, 'CoinGecko', cgFetchedAt),
    liquidityUsd: sourced(liquidity, 'CoinGecko', cgFetchedAt),
    volume24hUsd: sourced(volume, 'CoinGecko', cgFetchedAt),
    poolAgeDays: sourced(age, 'CoinGecko', cgFetchedAt),
    poolCount: sourced(poolCount, 'CoinGecko', cgFetchedAt),
    primaryPool: poolRef ?? sourced<PoolRef>(null, 'CoinGecko', cgFetchedAt, 'No usable pool returned.'),
    mintAuthority: mintInfo
      ? sourced(
          mintInfo.mintAuthority,
          'Solana RPC',
          rpcFetchedAt,
          mintInfo.mintAuthority ? undefined : 'Revoked: the mint authority is not set.',
        )
      : sourced<string | null>(null, 'Solana RPC', rpcFetchedAt, 'Mint account unavailable.'),
    freezeAuthority: mintInfo
      ? sourced(
          mintInfo.freezeAuthority,
          'Solana RPC',
          rpcFetchedAt,
          mintInfo.freezeAuthority ? undefined : 'Revoked: the freeze authority is not set.',
        )
      : sourced<string | null>(null, 'Solana RPC', rpcFetchedAt, 'Mint account unavailable.'),
    top10HolderPct: sourced(holders.pct, 'Solana RPC', rpcFetchedAt, holders.note),
    topHolders: sourced(holders.shares, 'Solana RPC', rpcFetchedAt, holders.note),
    coingeckoId: sourced(coingeckoId, 'CoinGecko', cgFetchedAt),
    asOf: new Date().toISOString(),
    problems,
  };

  return snapshot;
}
