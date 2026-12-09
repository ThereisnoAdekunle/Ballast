import { describe, expect, it } from 'vitest';
import { impliedExitCostPct, toBaseUnits } from './jupiter.js';

describe('impliedExitCostPct', () => {
  it('measures the gap between proceeds and spot', () => {
    // 1,000 USDC out for a 1,000 USD position: nothing lost.
    expect(impliedExitCostPct('1000000000', 1_000, 1, 6)).toBeCloseTo(0, 6);
    // 970 USDC out for 1,000 USD: 3% cost.
    expect(impliedExitCostPct('970000000', 1_000, 1, 6)).toBeCloseTo(3, 6);
  });

  it('clamps quote noise at zero rather than reporting a negative cost', () => {
    expect(impliedExitCostPct('1001000000', 1_000, 1, 6)).toBe(0);
  });

  it('returns null when inputs cannot produce a number', () => {
    expect(impliedExitCostPct('0', 1_000, 1, 6)).toBeNull();
    expect(impliedExitCostPct('1000000000', 0, 1, 6)).toBeNull();
    expect(impliedExitCostPct('abc', 1_000, 1, 6)).toBeNull();
  });
});

describe('toBaseUnits', () => {
  it('scales by decimals without floating point dust', () => {
    expect(toBaseUnits(1, 6)).toBe('1000000');
    expect(toBaseUnits(0.1, 9)).toBe('100000000');
    expect(toBaseUnits(2_500_000, 6)).toBe('2500000000000');
  });

  it('returns zero for non-positive or invalid amounts', () => {
    expect(toBaseUnits(0, 6)).toBe('0');
    expect(toBaseUnits(-5, 6)).toBe('0');
    expect(toBaseUnits(Number.NaN, 6)).toBe('0');
  });
});
