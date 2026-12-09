import { describe, expect, it } from 'vitest';
import type { Holding, RiskResult, Verdict } from './types.js';
import { buildPortfolio, bySeverity, isAtRisk } from './portfolio.js';

const AT = '2026-12-02T10:00:00.000Z';
const WALLET = 'Wallet1111111111111111111111111111111111111';

function risk(
  mint: string,
  verdict: Verdict,
  exitCostPct: number | null,
  exitCostUsd: number | null,
): RiskResult {
  return {
    mint,
    sizeUsd: 1_000,
    limitPct: 2,
    exitCostPct,
    exitCostUsd,
    maxSafeSizeUsd: null,
    verdict,
    stress: [],
    signals: [],
    model: null,
    asOf: AT,
    problems: [],
  };
}

function holding(mint: string, symbol: string, amount: number, valueUsd: number | null): Holding {
  return { mint, symbol, amount, valueUsd };
}

describe('buildPortfolio', () => {
  it('sums priced holdings and their exit costs', () => {
    const holdings = [
      holding('mintA', 'AAA', 100, 1_200),
      holding('mintB', 'BBB', 50, 800),
    ];
    const summary = buildPortfolio({
      wallet: WALLET,
      holdings,
      risks: new Map([
        ['mintA', risk('mintA', 'CLEAR', 0.5, 6)],
        ['mintB', risk('mintB', 'WARN', 3, 24)],
      ]),
      asOf: AT,
    });

    expect(summary.totalValueUsd).toBe(2000);
    expect(summary.exitCostUsd).toBe(30);
    expect(summary.holdingsCount).toBe(2);
    expect(summary.atRiskCount).toBe(1);
    expect(summary.riskiest?.mint).toBe('mintB');
    expect(summary.problems).toEqual([]);
  });

  it('withholds the total rather than understating it when a holding has no price', () => {
    const summary = buildPortfolio({
      wallet: WALLET,
      holdings: [holding('mintA', 'AAA', 100, 1_200), holding('mintB', 'BBB', 50, null)],
      risks: new Map([
        ['mintA', risk('mintA', 'CLEAR', 0.5, 6)],
        ['mintB', risk('mintB', 'CLEAR', 0.5, 6)],
      ]),
    });

    expect(summary.totalValueUsd).toBeNull();
    expect(summary.problems.some((problem) => problem.includes('no price'))).toBe(true);
  });

  it('withholds the aggregate exit cost when one priced holding was never assessed', () => {
    const summary = buildPortfolio({
      wallet: WALLET,
      holdings: [holding('mintA', 'AAA', 100, 1_200), holding('mintB', 'BBB', 50, 800)],
      risks: new Map([['mintA', risk('mintA', 'CLEAR', 0.5, 6)]]),
    });

    expect(summary.exitCostUsd).toBeNull();
    expect(summary.totalValueUsd).toBe(2000);
    expect(summary.rows.find((row) => row.mint === 'mintB')?.risk).toBeNull();
    expect(summary.problems.some((problem) => problem.includes('not assessed'))).toBe(true);
  });

  it('counts only WARN and BLOCK as at risk', () => {
    const summary = buildPortfolio({
      wallet: WALLET,
      holdings: [
        holding('clear', 'CLEAR', 1, 100),
        holding('warn', 'WARN', 1, 100),
        holding('block', 'BLOCK', 1, 100),
        holding('nope', 'UNAVAILABLE', 1, 100),
      ],
      risks: new Map([
        ['clear', risk('clear', 'CLEAR', 0.5, 0.5)],
        ['warn', risk('warn', 'WARN', 3, 3)],
        ['block', risk('block', 'BLOCK', 20, 20)],
        ['nope', risk('nope', 'UNAVAILABLE', null, null)],
      ]),
    });

    expect(summary.atRiskCount).toBe(2);
    expect(summary.needsAttention.map((row) => row.mint)).toEqual(['block', 'warn']);
    expect(summary.exitCostUsd).toBeNull();
  });

  it('sorts by dollars at risk before percentage, with unknown dollars last', () => {
    const rows = [
      { mint: 'unknown', symbol: 'X', amount: 1, valueUsd: 10_000, risk: risk('unknown', 'WARN', 9, null) },
      { mint: 'big', symbol: 'B', amount: 1, valueUsd: 40_000, risk: risk('big', 'WARN', 2.5, 1_000) },
      { mint: 'small', symbol: 'S', amount: 1, valueUsd: 100, risk: risk('small', 'BLOCK', 30, 30) },
    ];
    const sorted = [...rows].sort(bySeverity);

    expect(sorted.map((row) => row.mint)).toEqual(['big', 'small', 'unknown']);
  });

  it('treats an empty wallet as worth zero, not unknown', () => {
    const summary = buildPortfolio({ wallet: WALLET, holdings: [], risks: new Map(), asOf: AT });

    expect(summary.totalValueUsd).toBe(0);
    expect(summary.exitCostUsd).toBe(0);
    expect(summary.holdingsCount).toBe(0);
    expect(summary.riskiest).toBeNull();
  });

  it('never reports a holding with no risk entry as at risk', () => {
    const summary = buildPortfolio({
      wallet: WALLET,
      holdings: [holding('mintA', 'AAA', 100, 1_200)],
      risks: new Map(),
    });

    expect(isAtRisk(summary.rows[0]!)).toBe(false);
    expect(summary.riskiest).toBeNull();
    expect(summary.atRiskCount).toBe(0);
  });
});
