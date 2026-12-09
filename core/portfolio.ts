import type {
  Holding,
  PortfolioRow,
  PortfolioSummary,
  RiskResult,
  Verdict,
} from './types.js';

export interface PortfolioInput {
  wallet: string;
  holdings: Holding[];
  /**
   * Keyed by mint. A holding with no entry here has not been assessed — which is not the same
   * as being safe, so the aggregate cost stays null rather than counting it as zero.
   */
  risks: ReadonlyMap<string, RiskResult>;
  asOf?: string;
  problems?: string[];
}

const AT_RISK: ReadonlySet<Verdict> = new Set<Verdict>(['WARN', 'BLOCK']);

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

/** Warn+block count as at-risk; UNAVAILABLE is a gap in our data, reported separately. */
export function isAtRisk(row: PortfolioRow): boolean {
  return row.risk !== null && AT_RISK.has(row.risk.verdict);
}

/**
 * Sorts by dollars exposed first (worst exit cost the user is carrying), then by percent.
 * Rows whose dollar cost is unknown sort after known ones but are never dropped from the list.
 */
export function bySeverity(a: PortfolioRow, b: PortfolioRow): number {
  const aUsd = a.risk?.exitCostUsd ?? null;
  const bUsd = b.risk?.exitCostUsd ?? null;
  if (aUsd !== null && bUsd !== null && aUsd !== bUsd) return bUsd - aUsd;
  if (aUsd !== null && bUsd === null) return -1;
  if (aUsd === null && bUsd !== null) return 1;

  const aPct = a.risk?.exitCostPct ?? -1;
  const bPct = b.risk?.exitCostPct ?? -1;
  if (aPct !== bPct) return bPct - aPct;

  const aValue = a.valueUsd ?? -1;
  const bValue = b.valueUsd ?? -1;
  return bValue - aValue;
}

export function buildPortfolio(input: PortfolioInput): PortfolioSummary {
  const problems = [...(input.problems ?? [])];

  const rows: PortfolioRow[] = input.holdings.map((holding) => ({
    ...holding,
    risk: input.risks.get(holding.mint) ?? null,
  }));

  const priced = rows.filter((row) => row.valueUsd !== null);
const counted = priced.filter((row) => (row.valueUsd ?? 0) >= 1);
  const unpriced = rows.filter((row) => row.valueUsd === null);

  if (unpriced.length > 0) {
    problems.push(
      `${unpriced.length} holding${unpriced.length === 1 ? ' has' : 's have'} no price; excluded from the total value, which counts priced holdings of $1+.`,
    );
  }

  const totalValueUsd =
    rows.length === 0 ? 0 : counted.length > 0 ? round2(counted.reduce((sum, row) => sum + (row.valueUsd ?? 0), 0)) : priced.length > 0 ? 0 : null;

  const costsKnown = priced.every(
    (row) => row.risk !== null && row.risk.exitCostUsd !== null && row.risk.exitCostPct !== null,
  );
  const exitCostUsd = costsKnown
    ? round2(priced.reduce((sum, row) => sum + (row.risk?.exitCostUsd ?? 0), 0))
    : null;

  if (priced.length > 0 && !costsKnown) {
    problems.push(
      'Exit cost is unknown for at least one holding, so the portfolio exit cost is withheld rather than understated.',
    );
  }

  const assessed = rows.filter((row) => row.risk !== null);
  if (assessed.length < rows.length) {
    problems.push(
      `${rows.length - assessed.length} holding${rows.length - assessed.length === 1 ? ' was' : 's were'} not assessed (no liquidity, no model, or data unavailable).`,
    );
  }

  const needsAttention = assessed.filter(isAtRisk).sort(bySeverity);
  const riskiest = [...assessed].sort(bySeverity)[0] ?? null;

  return {
    wallet: input.wallet,
    totalValueUsd,
    exitCostUsd,
    holdingsCount: rows.length,
    atRiskCount: needsAttention.length,
    riskiest,
    rows,
    needsAttention,
    asOf: input.asOf ?? new Date().toISOString(),
    problems: [...new Set(problems)],
  };
}
