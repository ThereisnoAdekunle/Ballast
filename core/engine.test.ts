import { describe, expect, it } from 'vitest';
import type { ModelInfo, PoolRef, Sourced, TokenSnapshot } from './types.js';
import { assessExitRisk, verdictFor } from './engine.js';
import { calibrate, exitCostFraction, maxSafeSizeUsd } from './exitModel.js';

const AT = '2026-12-02T10:00:00.000Z';

function value<T>(input: T | null, note?: string): Sourced<T> {
  const out: Sourced<T> = { value: input, source: 'CoinGecko', fetchedAt: AT };
  if (note) out.note = note;
  return out;
}

function snapshot(overrides: Partial<TokenSnapshot> = {}): TokenSnapshot {
  return {
    mint: 'MoonCat111111111111111111111111111111111111',
    network: 'solana',
    symbol: value('MOONCAT'),
    name: value('Moon Cat'),
    decimals: { value: 6, source: 'Solana RPC', fetchedAt: AT },
    priceUsd: value(0.0004),
    supply: { value: 1_000_000, source: 'Solana RPC', fetchedAt: AT },
    liquidityUsd: value(100_000),
    volume24hUsd: value(40_000),
    poolAgeDays: value(12),
    poolCount: value(2),
    primaryPool: value<PoolRef>(null),
    mintAuthority: {
      value: null,
      source: 'Solana RPC',
      fetchedAt: AT,
      note: 'Revoked: the mint authority is not set.',
    },
    freezeAuthority: {
      value: null,
      source: 'Solana RPC',
      fetchedAt: AT,
      note: 'Revoked: the freeze authority is not set.',
    },
    top10HolderPct: {
      value: 18,
      source: 'Solana RPC',
      fetchedAt: AT,
      note: 'Largest token accounts, including pool vaults — concentration of accounts, not of beneficial owners.',
    },
    topHolders: value([]),
    coingeckoId: value('moon-cat'),
    asOf: AT,
    problems: [],
    ...overrides,
  };
}

const model: ModelInfo = {
  name: 'calibrated-power-law',
  coefficient: 0.05,
  exponent: 1,
  calibrated: true,
  note: 'fixture',
};

describe('verdictFor', () => {
  it('is CLEAR at the limit and WARN up to twice it', () => {
    expect(verdictFor(0.5, 1)).toBe('CLEAR');
    expect(verdictFor(1, 1)).toBe('CLEAR');
    expect(verdictFor(1.01, 1)).toBe('WARN');
    expect(verdictFor(2, 1)).toBe('WARN');
    expect(verdictFor(2.01, 1)).toBe('BLOCK');
  });
});

describe('exit model', () => {
  it('recovers the parameters that generated the points', () => {
    const truth = { coefficient: 0.22, exponent: 1.46 };
    const points = [5_000, 10_000, 25_000].map((sizeUsd) => ({
      sizeUsd,
      liquidityUsd: 120_000,
      costFraction: exitCostFraction(truth, sizeUsd, 120_000)!,
    }));

    const fitted = calibrate(points);
    expect(fitted).not.toBeNull();
    expect(fitted!.exponent).toBeCloseTo(1.46, 6);
    expect(fitted!.coefficient).toBeCloseTo(0.22, 6);
  });

  it('needs at least two usable points', () => {
    expect(calibrate([])).toBeNull();
    expect(calibrate([{ sizeUsd: 1, liquidityUsd: 1, costFraction: 0.01 }])).toBeNull();
  });

  it('inverts to the largest size that clears the limit', () => {
    const params = { coefficient: 0.25, exponent: 1.5 };
    const size = maxSafeSizeUsd(params, 100_000, 1)!;
    const cost = exitCostFraction(params, size, 100_000)! * 100;
    expect(cost).toBeCloseTo(1, 6);
  });

  it('returns null for unusable liquidity', () => {
    expect(exitCostFraction({ coefficient: 1, exponent: 1 }, 1_000, 0)).toBeNull();
    expect(maxSafeSizeUsd({ coefficient: 1, exponent: 1 }, 0, 1)).toBeNull();
  });
});

describe('assessExitRisk', () => {
  it('refuses a verdict until the model is calibrated', () => {
    const result = assessExitRisk({ snapshot: snapshot(), sizeUsd: 5_000, limitPct: 1, model: null });
    expect(result.verdict).toBe('UNAVAILABLE');
    expect(result.exitCostPct).toBeNull();
    expect(result.problems.join(' ')).toMatch(/not been calibrated/);
  });

  it('refuses a verdict when liquidity is missing', () => {
    const result = assessExitRisk({
      snapshot: snapshot({ liquidityUsd: value<number>(null), problems: ['No pool with USD reserves was returned by CoinGecko; exit cost cannot be modelled.'] }),
      sizeUsd: 5_000,
      limitPct: 1,
      model,
    });
    expect(result.verdict).toBe('UNAVAILABLE');
    expect(result.problems.join(' ')).toMatch(/Liquidity is unavailable/);
  });

  it('computes the cost and its dollar value', () => {
    const result = assessExitRisk({ snapshot: snapshot(), sizeUsd: 10_000, limitPct: 1, model });
    // 0.05 * (10_000 / 100_000) = 0.5%
    expect(result.exitCostPct).toBeCloseTo(0.5, 8);
    expect(result.exitCostUsd).toBeCloseTo(50, 8);
    expect(result.verdict).toBe('CLEAR');
  });

  it('grades stress scenarios against the same limit', () => {
    const result = assessExitRisk({
      snapshot: snapshot({ liquidityUsd: value(20_000) }),
      sizeUsd: 5_000,
      limitPct: 1,
      model,
    });
    // 0.05 * (5_000 / 20_000) = 1.25% -> WARN; -30% depth -> 1.786% -> WARN; -50% -> 2.5% -> BLOCK
    expect(result.exitCostPct).toBeCloseTo(1.25, 8);
    expect(result.verdict).toBe('WARN');
    const fifty = result.stress.find((point) => point.dropPct === 0.5)!;
    expect(fifty.exitCostPct).toBeCloseTo(2.5, 8);
    expect(fifty.verdict).toBe('BLOCK');
  });

  it('reports the largest position that still clears the limit', () => {
    const result = assessExitRisk({ snapshot: snapshot(), sizeUsd: 10_000, limitPct: 1, model });
    // coefficient 0.05, exponent 1: size = 100_000 * 0.01 / 0.05 = 20_000
    expect(result.maxSafeSizeUsd).toBeCloseTo(20_000, 6);
  });

  it('flags live authorities and thin turnover without changing the numeric verdict', () => {
    const result = assessExitRisk({
      snapshot: snapshot({
        mintAuthority: { value: 'Auth1111111111111111111111111111111111111111', source: 'Solana RPC', fetchedAt: AT },
        volume24hUsd: value(1_000),
      }),
      sizeUsd: 1_000,
      limitPct: 1,
      model,
    });

    expect(result.verdict).toBe('CLEAR');
    expect(result.signals.find((signal) => signal.key === 'mintAuthority')?.status).toBe('RISK');
    expect(result.signals.find((signal) => signal.key === 'turnover')?.status).toBe('RISK');
  });

  it('marks missing holder data as unavailable, not as zero', () => {
    const result = assessExitRisk({
      snapshot: snapshot({ top10HolderPct: value<number>(null, 'Holder data unavailable.') }),
      sizeUsd: 1_000,
      limitPct: 1,
      model,
    });
    const signal = result.signals.find((entry) => entry.key === 'top10');
    expect(signal?.value).toBe('Unavailable');
    expect(signal?.status).toBe('UNAVAILABLE');
  });

  it('rejects a non-positive size instead of producing a cost', () => {
    const result = assessExitRisk({ snapshot: snapshot(), sizeUsd: 0, limitPct: 1, model });
    expect(result.verdict).toBe('UNAVAILABLE');
    expect(result.problems.join(' ')).toMatch(/greater than zero/);
  });
});
