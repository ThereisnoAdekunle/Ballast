import { describe, expect, it } from 'vitest';
import { extractRoute, impliedExitCostPct, toBaseUnits, type JupiterOrderResponse } from './jupiter.js';

function order(routePlan: unknown[] | undefined): JupiterOrderResponse {
  return { inputMint: 'in', outputMint: 'out', inAmount: '1', outAmount: '2', routePlan };
}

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

describe('extractRoute', () => {
  it('reads documented swapInfo hops with labels and percentages', () => {
    const hops = extractRoute(
      order([
        { swapInfo: { ammKey: 'POOL_A', label: 'Raydium', inAmount: '10', outAmount: '9' }, percent: 62.5 },
        { swapInfo: { ammKey: 'POOL_B', label: 'PumpSwap', inAmount: '9', outAmount: '8' }, percent: 37.5 },
      ]),
    );
    expect(hops).toEqual([
      { dex: 'Raydium', ammKey: 'POOL_A', percent: 62.5, inAmount: '10', outAmount: '9' },
      { dex: 'PumpSwap', ammKey: 'POOL_B', percent: 37.5, inAmount: '9', outAmount: '8' },
    ]);
  });

  it('accepts a flat hop shape without the swapInfo wrapper', () => {
    const hops = extractRoute(order([{ ammKey: 'POOL_C', label: 'Orca', percent: 100 }]));
    expect(hops).toEqual([{ dex: 'Orca', ammKey: 'POOL_C', percent: 100, inAmount: null, outAmount: null }]);
  });

  it('drops entries with neither a label nor an amm key', () => {
    expect(extractRoute(order([{ percent: 50 }, 'junk', null]))).toBeNull();
  });

  it('returns null when no plan is present or it is empty', () => {
    expect(extractRoute(order(undefined))).toBeNull();
    expect(extractRoute(order([]))).toBeNull();
  });
});
