import { describe, expect, it } from 'vitest';
import type { CgIncludedPool, CgTokenResponse } from './coingecko.js';
import {
  asMint,
  buildSnapshot,
  holderConcentration,
  parseNumeric,
  poolAgeDays,
  selectPrimaryPool,
  stripNetworkPrefix,
} from './normalize.js';

const TOKEN = 'MoonCat111111111111111111111111111111111111';
const POOL_A = 'PoolA11111111111111111111111111111111111111';
const POOL_B = 'PoolB11111111111111111111111111111111111111';
const USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';

function pool(overrides: Partial<CgIncludedPool['attributes']> & { id?: string } = {}): CgIncludedPool {
  const { id, ...attributes } = overrides;
  return {
    id: id ?? 'pool-1',
    type: 'pool',
    attributes: {
      address: POOL_A,
      name: 'MOONCAT / SOL',
      pool_created_at: '2026-11-20T00:00:00Z',
      base_token_price_usd: '0.0004',
      quote_token_price_usd: '180',
      reserve_in_usd: '50000',
      volume_usd: { h24: '12000' },
      ...attributes,
    },
    relationships: {
      base_token: { data: { id: `solana_${TOKEN}`, type: 'token' } },
      quote_token: { data: { id: `solana_${USDC}`, type: 'token' } },
      dex: { data: { id: 'raydium', type: 'dex' } },
    },
  };
}

function cgResponse(pools: CgIncludedPool[]): CgTokenResponse {
  return {
    data: {
      id: `solana_${TOKEN}`,
      type: 'token',
      attributes: {
        address: TOKEN,
        name: 'Moon Cat',
        symbol: 'MOONCAT',
        decimals: 6,
        coingecko_coin_id: null,
        image_url: null,
        price_usd: '0.0004',
        total_supply: '1000000',
        total_reserve_in_usd: '50000',
        market_cap_usd: '400',
        volume_usd: { h24: '9000' },
      },
    },
    included: pools,
  };
}

describe('parseNumeric', () => {
  it('accepts numeric strings and numbers', () => {
    expect(parseNumeric('12.5')).toBe(12.5);
    expect(parseNumeric(3)).toBe(3);
  });

  it('returns null for missing or malformed values rather than zero', () => {
    expect(parseNumeric(null)).toBeNull();
    expect(parseNumeric('abc')).toBeNull();
    expect(parseNumeric('')).toBeNull();
  });
});

describe('ids', () => {
  it('strips the network prefix', () => {
    expect(stripNetworkPrefix(`solana_${USDC}`, 'solana')).toBe(USDC);
    expect(stripNetworkPrefix(USDC, 'solana')).toBe(USDC);
  });

  it('only accepts base58 mints', () => {
    expect(asMint(`solana_${USDC}`, 'solana')).toBe(USDC);
    expect(asMint('solana', 'solana')).toBeNull();
    expect(asMint('not a mint', 'solana')).toBeNull();
  });
});

describe('selectPrimaryPool', () => {
  it('chooses the deepest pool whose base token is the checked token', () => {
    const shallow = pool({ id: 'a', address: POOL_A, reserve_in_usd: '10000' });
    const deep = pool({ id: 'b', address: POOL_B, reserve_in_usd: '90000' });
    expect(selectPrimaryPool([shallow, deep], `solana_${TOKEN}`, 'solana')?.id).toBe('b');
  });

  it('ignores pools with no reserve', () => {
    const empty = pool({ id: 'empty', reserve_in_usd: '0' });
    expect(selectPrimaryPool([empty], `solana_${TOKEN}`, 'solana')).toBeNull();
  });

  it('falls back to the deepest pool when none lists the token as base', () => {
    const other = pool({ id: 'other' });
    other.relationships = { ...other.relationships, base_token: { data: { id: `solana_${USDC}` } } };
    expect(selectPrimaryPool([other], `solana_${TOKEN}`, 'solana')?.id).toBe('other');
  });
});

describe('holderConcentration', () => {
  it('computes the top-10 share of supply and flags the methodology', () => {
    const accounts = Array.from({ length: 12 }, (_, index) => ({
      address: `account-${index}`,
      uiAmount: 100_000,
    }));
    const result = holderConcentration(accounts, 1_000_000);
    expect(result.pct).toBeCloseTo(100, 5);
    expect(result.shares).toHaveLength(10);
    expect(result.note).toMatch(/pool vaults/i);
  });

  it('returns null without supply', () => {
    const result = holderConcentration([{ address: 'a', uiAmount: 1 }], null);
    expect(result.pct).toBeNull();
  });
});

describe('poolAgeDays', () => {
  it('is zero for a pool created now and null for a bad date', () => {
    const now = Date.parse('2026-12-02T00:00:00Z');
    expect(poolAgeDays('2026-12-02T00:00:00Z', now)).toBe(0);
    expect(poolAgeDays('2026-11-02T00:00:00Z', now)).toBeCloseTo(30, 5);
    expect(poolAgeDays('not-a-date', now)).toBeNull();
  });
});

describe('buildSnapshot', () => {
  it('maps sources and timestamps onto every value', () => {
    const snapshot = buildSnapshot({
      mint: TOKEN,
      network: 'solana',
      cg: cgResponse([pool()]),
      mintInfo: {
        mintAuthority: null,
        freezeAuthority: null,
        supply: '1000000000000',
        decimals: 6,
      },
      largest: [{ address: 'vault', uiAmount: 250_000 }],
      cgFetchedAt: '2026-12-02T10:00:00.000Z',
      rpcFetchedAt: '2026-12-02T10:00:01.000Z',
    });

    expect(snapshot.symbol).toEqual({
      value: 'MOONCAT',
      source: 'CoinGecko',
      fetchedAt: '2026-12-02T10:00:00.000Z',
    });
    expect(snapshot.priceUsd.value).toBe(0.0004);
    expect(snapshot.liquidityUsd.value).toBe(50_000);
    expect(snapshot.supply.value).toBe(1_000_000);
    expect(snapshot.supply.source).toBe('Solana RPC');
    expect(snapshot.mintAuthority.value).toBeNull();
    expect(snapshot.mintAuthority.note).toMatch(/revoked/i);
    expect(snapshot.freezeAuthority.note).toMatch(/revoked/i);
    expect(snapshot.top10HolderPct.value).toBeCloseTo(25, 5);
    expect(snapshot.primaryPool.value?.quoteTokenMint).toBe(USDC);
    expect(snapshot.problems).toEqual([]);
  });

  it('reports missing RPC data instead of inventing zeros', () => {
    const snapshot = buildSnapshot({
      mint: TOKEN,
      network: 'solana',
      cg: cgResponse([pool()]),
      mintInfo: null,
      largest: null,
      cgFetchedAt: '2026-12-02T10:00:00.000Z',
      rpcFetchedAt: '2026-12-02T10:00:01.000Z',
    });

    expect(snapshot.supply.value).toBe(1_000_000);
    expect(snapshot.supply.source).toBe('CoinGecko');
    expect(snapshot.top10HolderPct.value).toBeNull();
    expect(snapshot.problems.join(' ')).toMatch(/Mint account unavailable/);
    expect(snapshot.problems.join(' ')).toMatch(/holder accounts unavailable/i);
  });

  it('reports a token with no pool as unmodeleable', () => {
    const snapshot = buildSnapshot({
      mint: TOKEN,
      network: 'solana',
      cg: cgResponse([]),
      mintInfo: { mintAuthority: TOKEN, freezeAuthority: null, supply: '1000000', decimals: 6 },
      largest: [],
      cgFetchedAt: '2026-12-02T10:00:00.000Z',
      rpcFetchedAt: '2026-12-02T10:00:01.000Z',
    });

    expect(snapshot.liquidityUsd.value).toBeNull();
    expect(snapshot.primaryPool.value).toBeNull();
    expect(snapshot.problems.join(' ')).toMatch(/No pool with USD reserves/);
  });
});
