export type DataSource = 'CoinGecko' | 'Solana RPC' | 'Jupiter' | 'Model';
export type Verdict = 'CLEAR' | 'WARN' | 'BLOCK';
export type ExitLimitPct = 2 | 5 | 10;
export type StressCase = 'base' | 'drop30' | 'drop50';

/** One hop of the aggregated route Jupiter chose, as reported by Jupiter itself. */
export interface RouteHopView {
  dex: string | null;
  ammKey: string | null;
  percent: number | null;
}

export interface AttributedValue<T = string> {
  value: T | null;
  source: DataSource;
  timestampIso: string | null;
  isEstimate?: boolean;
  detail?: string;
}

export interface CurvePoint {
  sizeUsd: number;
  baseImpactPct: number | null;
  drop30ImpactPct: number | null;
  drop50ImpactPct: number | null;
}

export interface TokenSignal {
  id: string;
  label: string;
  metric: AttributedValue<string>;
  status: 'ok' | 'caution' | 'unavailable';
}

export interface WalletHoldingRow {
  mint: string;
  symbol: string;
  balanceUi: number;
  balanceUsd: AttributedValue<number>;
  exitCostPct: AttributedValue<number>;
  exitCostUsd: AttributedValue<number>;
  maxSafeSizeUsd: AttributedValue<number>;
  stress30Pct: AttributedValue<number>;
  stress50Pct: AttributedValue<number>;
  verdict: Verdict | null;
  reasons: { message: string; source: DataSource; timestampIso: string | null }[];
  flags: {
    id: string;
    label: string;
    status: 'ok' | 'caution' | 'unavailable';
    valueText: string;
    source: DataSource;
    timestampIso: string | null;
  }[];
}

export interface PresetToken {
  mint: string;
  symbol: string;
  name: string;
  decimals: number;
  note: string;
}

export interface TokenAnalysisResponse {
  mode: 'live' | 'demo';
  isDemoFixture: boolean;
  mint: string;
  symbol: string | null;
  name: string | null;
  decimals: number | null;
  cgError?: string;
  input: {
    mint: string;
    symbol: string | null;
    priceUsd: number | null;
    poolLiquidityUsd: number | null;
    volume24hUsd: number | null;
    poolAgeDays: number | null;
    mintAuthority: string | null;
    freezeAuthority: string | null;
    top10HolderSharePct: number | null;
    jupiterImpactPct: number | null;
    timestamps: {
      coingecko: string | null;
      solana: string | null;
      jupiter: string | null;
    };
  };
  evaluation: {
    mint: string;
    symbol: string | null;
    sizeUsd: number;
    limitPct: ExitLimitPct;
    slippage: {
      sizeUsd: number;
      baseImpactPct: number | null;
      drop30ImpactPct: number | null;
      drop50ImpactPct: number | null;
      baseImpactUsd: number | null;
      drop30ImpactUsd: number | null;
      drop50ImpactUsd: number | null;
      isEstimate: true;
    };
    maxSafeSizeUsd: number | null;
    verdict: Verdict | null;
    reasons: { message: string; source: DataSource; timestampIso: string | null }[];
    flags: {
      id: string;
      label: string;
      status: 'ok' | 'caution' | 'unavailable';
      valueText: string;
      detail?: string;
      source: DataSource;
      timestampIso: string | null;
    }[];
    modelVsQuoteMismatch: boolean;
    curve: CurvePoint[];
  };
  quoteSummary: {
    inputMint: string;
    outputMint: string;
    inAmountRaw: string | null;
    outAmountRaw: string | null;
    routeLabels: string[];
    quoteResponse: unknown;
    error?: string;
  } | null;
}

export interface WalletDashboardResponse {
  mode: 'live' | 'demo';
  isDemoFixture: boolean;
  walletAddress: string;
  checkedAtIso: string;
  summary: {
    totalValueUsd: number;
    pricedCount: number;
    unpricedCount: number;
    estimatedExitCostUsd: number;
    estimatedExitCostPct: number | null;
    warnOrBlockCount: number;
    unavailableCount: number;
    riskiestHolding: any | null;
    holdings: any[];
    needsAttention: any[];
  };
}

export interface HistoryEntry {
  id: string;
  timestampIso: string;
  action: 'Check' | 'Swap blocked' | 'Swap confirmed';
  mint: string;
  symbol: string;
  sizeUsd: number;
  limitPct: ExitLimitPct;
  verdict: Verdict | null;
  txSignature?: string;
}

export interface UserSettings {
  defaultLimitPct: ExitLimitPct;
  defaultStress: 'drop30' | 'drop50';
}
