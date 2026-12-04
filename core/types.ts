/**
 * Plain data types shared by the data layer, the pure risk engine, the API and the web app.
 *
 * Rule: external inputs are wrapped in Sourced<T>. A number that reaches the UI cannot be
 * separated from where it came from or when it was fetched. A missing value is null, never 0.
 */

export type SourceName = 'CoinGecko' | 'Solana RPC' | 'Jupiter';
export type DataSource = SourceName | 'Model';

export interface Sourced<T> {
  value: T | null;
  source: SourceName;
  /** ISO-8601 timestamp of the response that produced this value. */
  fetchedAt: string;
  /** Why the value is null, or a caveat the UI must show. */
  note?: string;
}

export type Verdict = 'CLEAR' | 'WARN' | 'BLOCK' | 'UNAVAILABLE';
export type SignalStatus = 'OK' | 'WARN' | 'RISK' | 'UNAVAILABLE';

export interface HolderShare {
  address: string;
  pct: number;
}

export interface PoolRef {
  address: string;
  dex: string;
  /** Token-side reserves in USD. This is the depth the exit model uses. */
  reserveUsd: number;
  volume24hUsd: number | null;
  /** ISO timestamp. */
  createdAt: string;
  quoteTokenMint: string;
  quoteTokenPriceUsd: number | null;
}

/**
 * One token, normalized. Every field is either a sourced value or an explicitly null one.
 * `problems` records why something is missing so the UI can say "unavailable: <reason>".
 */
export interface TokenSnapshot {
  mint: string;
  network: string;
  symbol: Sourced<string>;
  name: Sourced<string>;
  decimals: Sourced<number>;
  priceUsd: Sourced<number>;
  supply: Sourced<number>;
  /** Primary pool reserve, in USD. */
  liquidityUsd: Sourced<number>;
  volume24hUsd: Sourced<number>;
  poolAgeDays: Sourced<number>;
  poolCount: Sourced<number>;
  primaryPool: Sourced<PoolRef>;
  mintAuthority: Sourced<string | null>;
  freezeAuthority: Sourced<string | null>;
  /** Top 10 token accounts as a share of supply. May include pool vaults; note says so. */
  top10HolderPct: Sourced<number>;
  topHolders: Sourced<HolderShare[]>;
  /** CoinGecko onchain token id, when present. */
  coingeckoId: Sourced<string>;
  asOf: string;
  problems: string[];
}

export interface StressPoint {
  /** Fraction of liquidity removed, e.g. 0.3 for -30%. */
  dropPct: number;
  exitCostPct: number;
  verdict: Verdict;
}

export interface Signal {
  key: string;
  label: string;
  /** Human-readable value, already formatted for display. */
  value: string;
  status: SignalStatus;
  source: DataSource;
  fetchedAt: string | null;
  note?: string;
}

export interface ModelInfo {
  name: string;
  /** cost = coefficient * (size / liquidity) ^ exponent, expressed as a fraction. */
  coefficient: number;
  exponent: number;
  calibrated: boolean;
  note: string;
}

export interface RiskResult {
  mint: string;
  sizeUsd: number;
  limitPct: number;
  exitCostPct: number | null;
  exitCostUsd: number | null;
  maxSafeSizeUsd: number | null;
  verdict: Verdict;
  stress: StressPoint[];
  signals: Signal[];
  model: ModelInfo | null;
  asOf: string;
  problems: string[];
}

export interface Holding {
  mint: string;
  symbol: string;
  amount: number;
  valueUsd: number | null;
}

export interface PortfolioRow extends Holding {
  risk: RiskResult | null;
}

export interface PortfolioSummary {
  wallet: string;
  totalValueUsd: number | null;
  exitCostUsd: number | null;
  holdingsCount: number;
  atRiskCount: number;
  riskiest: PortfolioRow | null;
  rows: PortfolioRow[];
  needsAttention: PortfolioRow[];
  asOf: string;
  problems: string[];
}

export interface QuoteResult {
  inputMint: string;
  outputMint: string;
  inAmount: string;
  outAmount: string;
  router: string | null;
  /** Computed from the quote against spot: 1 - outUsd / sizeUsd, in percent. */
  impliedExitCostPct: number | null;
  outUsd: number | null;
  requestedSizeUsd: number;
  fetchedAt: string;
}
