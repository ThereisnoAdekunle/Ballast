import { describe, expect, it } from 'vitest';
import { guardSwap, type GuardInput } from './guard.js';

const BASE: GuardInput = {
  verdict: 'CLEAR',
  sizeUsd: 5_000,
  limitPct: 2,
  modelCostPct: 0.9,
  quoteCostPct: 1.1,
  maxSafeSizeUsd: 12_400,
};

function guard(overrides: Partial<GuardInput>) {
  return guardSwap({ ...BASE, ...overrides });
}

describe('guardSwap', () => {
  it('blocks when no verdict exists', () => {
    const decision = guard({ verdict: 'UNAVAILABLE', modelCostPct: null, quoteCostPct: null });
    expect(decision.action).toBe('block');
    expect(decision.reason).toContain('could not estimate');
  });

  it('blocks a BLOCK verdict and offers the largest size that clears the limit', () => {
    const decision = guard({ verdict: 'BLOCK', modelCostPct: 11.6, quoteCostPct: 12.4, maxSafeSizeUsd: 1_180.8 });
    expect(decision.action).toBe('block');
    expect(decision.suggestedSizeUsd).toBe(1_180);
    expect(decision.reason).toContain('$1,180');
  });

  it('never suggests a resize when the current size already fits', () => {
    const decision = guard({ verdict: 'BLOCK', modelCostPct: 4, maxSafeSizeUsd: 9_000 });
    expect(decision.action).toBe('block');
    expect(decision.suggestedSizeUsd).toBeNull();
  });

  it('asks for confirmation on WARN, and allows once confirmed', () => {
    const unconfirmed = guard({ verdict: 'WARN', modelCostPct: 3.1, quoteCostPct: 3.2 });
    expect(unconfirmed.action).toBe('confirm');
    expect(unconfirmed.reason).toContain('above your 2% limit');

    const confirmed = guard({ verdict: 'WARN', modelCostPct: 3.1, quoteCostPct: 3.2, confirmed: true });
    expect(confirmed.action).toBe('allow');
    expect(confirmed.reason).toContain('Confirmed');
  });

  it('allows a CLEAR exit whose live quote agrees', () => {
    const decision = guard({});
    expect(decision.action).toBe('allow');
    expect(decision.mismatch).toBe(false);
    expect(decision.suggestedSizeUsd).toBeNull();
  });

  it('allows a CLEAR exit when no live quote was available, and says so', () => {
    const decision = guard({ quoteCostPct: null });
    expect(decision.action).toBe('allow');
    expect(decision.reason).toContain('No live quote');
  });

  it('blocks when the live quote is more than twice the limit, even if the model said CLEAR', () => {
    const decision = guard({ quoteCostPct: 6.4 });
    expect(decision.action).toBe('block');
    expect(decision.mismatch).toBe(true);
    expect(decision.reason).toContain('live quote');
  });

  it('downgrades a CLEAR model to confirmation when the quote is above the limit', () => {
    const decision = guard({ quoteCostPct: 2.6 });
    expect(decision.action).toBe('confirm');
    expect(decision.mismatch).toBe(true);
    expect(decision.reason).toContain('2.60%');
  });

  it('flags a material mismatch even when the quote is still inside the limit', () => {
    const decision = guard({ modelCostPct: 0.2, quoteCostPct: 1.5 });
    expect(decision.action).toBe('confirm');
    expect(decision.mismatch).toBe(true);
  });

  it('does not call a small difference a mismatch', () => {
    const decision = guard({ modelCostPct: 0.9, quoteCostPct: 1.6 });
    expect(decision.action).toBe('allow');
    expect(decision.mismatch).toBe(false);
  });
});