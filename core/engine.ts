import type {
  ModelInfo,
  RiskResult,
  Signal,
  SignalStatus,
  StressPoint,
  TokenSnapshot,
  Verdict,
} from './types.js';
import { exitCostFraction, maxSafeSizeUsd, type ModelParams } from './exitModel.js';

/** Cost at or below the limit is CLEAR; up to twice the limit is WARN; beyond that, BLOCK. */
export function verdictFor(costPct: number, limitPct: number): Verdict {
  if (costPct <= limitPct) return 'CLEAR';
  if (costPct <= limitPct * 2) return 'WARN';
  return 'BLOCK';
}

export function modelToParams(model: ModelInfo): ModelParams {
  return { coefficient: model.coefficient, exponent: model.exponent };
}

function usd(value: number): string {
  return `$${Math.round(value).toLocaleString('en-US')}`;
}

function pct(value: number): string {
  return `${value.toFixed(value < 10 ? 2 : 1)}%`;
}

function signal(
  key: string,
  label: string,
  value: string,
  status: SignalStatus,
  source: Signal['source'],
  fetchedAt: string | null,
  note?: string,
): Signal {
  const out: Signal = { key, label, value, status, source, fetchedAt };
  if (note) out.note = note;
  return out;
}

function authoritySignal(
  key: string,
  label: string,
  field: TokenSnapshot['mintAuthority'],
): Signal {
  if (field.value !== null) {
    return signal(key, label, `Active (${field.value.slice(0, 4)}…${field.value.slice(-4)})`, 'RISK', field.source, field.fetchedAt, 'This authority can still change the token.');
  }
  if (field.note?.toLowerCase().includes('revoked')) {
    return signal(key, label, 'Revoked', 'OK', field.source, field.fetchedAt, field.note);
  }
  return signal(key, label, 'Unavailable', 'UNAVAILABLE', field.source, field.fetchedAt, field.note);
}

export function buildSignals(snapshot: TokenSnapshot): Signal[] {
  const signals: Signal[] = [];

  const liquidity = snapshot.liquidityUsd;
  signals.push(
    signal(
      'liquidity',
      'Pool liquidity',
      liquidity.value === null ? 'Unavailable' : usd(liquidity.value),
      liquidity.value === null ? 'UNAVAILABLE' : liquidity.value < 10_000 ? 'RISK' : liquidity.value < 50_000 ? 'WARN' : 'OK',
      liquidity.source,
      liquidity.fetchedAt,
      liquidity.note,
    ),
  );

  const age = snapshot.poolAgeDays;
  signals.push(
    signal(
      'poolAge',
      'Pool age',
      age.value === null ? 'Unavailable' : age.value < 1 ? `${(age.value * 24).toFixed(1)} h` : `${age.value.toFixed(0)} d`,
      age.value === null ? 'UNAVAILABLE' : age.value < 1 ? 'RISK' : age.value < 7 ? 'WARN' : 'OK',
      age.source,
      age.fetchedAt,
      age.note,
    ),
  );

  const volume = snapshot.volume24hUsd;
  const turnover =
    volume.value !== null && liquidity.value !== null && liquidity.value > 0
      ? volume.value / liquidity.value
      : null;
  signals.push(
    signal(
      'turnover',
      '24h volume / liquidity',
      turnover === null ? 'Unavailable' : `${turnover.toFixed(2)}×`,
      turnover === null ? 'UNAVAILABLE' : turnover < 0.1 ? 'RISK' : turnover < 0.3 ? 'WARN' : 'OK',
      'CoinGecko',
      volume.fetchedAt,
      turnover === null ? 'Needs both 24h volume and liquidity.' : 'Thin turnover means few exit counterparties.',
    ),
  );

  signals.push(authoritySignal('mintAuthority', 'Mint authority', snapshot.mintAuthority));
  signals.push(authoritySignal('freezeAuthority', 'Freeze authority', snapshot.freezeAuthority));

  const holders = snapshot.top10HolderPct;
  signals.push(
    signal(
      'top10',
      'Top 10 token accounts',
      holders.value === null ? 'Unavailable' : `${pct(holders.value)} of supply`,
      holders.value === null ? 'UNAVAILABLE' : holders.value > 50 ? 'RISK' : holders.value > 30 ? 'WARN' : 'OK',
      holders.source,
      holders.fetchedAt,
      holders.note,
    ),
  );

  const price = snapshot.priceUsd;
  signals.push(
    signal(
      'price',
      'Price',
      price.value === null ? 'Unavailable' : `$${price.value.toPrecision(6)}`,
      price.value === null ? 'UNAVAILABLE' : 'OK',
      price.source,
      price.fetchedAt,
      price.note,
    ),
  );

  return signals;
}

export interface AssessInput {
  snapshot: TokenSnapshot;
  sizeUsd: number;
  /** Maximum acceptable exit cost, in percent. */
  limitPct: number;
  /** Fitted against real quotes. Null means no verdict is possible yet. */
  model: ModelInfo | null;
  /** Liquidity drops tested in the stress panel. Defaults to 30% and 50%. */
  stressDrops?: number[];
}

const UNAVAILABLE_RESULT = (
  input: AssessInput,
  problems: string[],
  signals: Signal[],
  asOf: string,
): RiskResult => ({
  mint: input.snapshot.mint,
  sizeUsd: input.sizeUsd,
  limitPct: input.limitPct,
  exitCostPct: null,
  exitCostUsd: null,
  maxSafeSizeUsd: null,
  verdict: 'UNAVAILABLE',
  stress: [],
  signals,
  model: input.model,
  asOf,
  problems,
});

export function assessExitRisk(input: AssessInput): RiskResult {
  const { snapshot, sizeUsd, limitPct, model } = input;
  const asOf = new Date().toISOString();
  const signals = buildSignals(snapshot);
  const problems = [...snapshot.problems];

  if (!Number.isFinite(sizeUsd) || sizeUsd <= 0) problems.push('Position size must be greater than zero.');
  if (!Number.isFinite(limitPct) || limitPct <= 0) problems.push('Exit limit must be greater than zero.');
  if (!model) problems.push('The exit-cost model has not been calibrated against live quotes yet.');

  const liquidity = snapshot.liquidityUsd.value;
  if (liquidity === null) problems.push('Liquidity is unavailable; exit cost cannot be modelled.');

  if (!model || liquidity === null || !Number.isFinite(sizeUsd) || sizeUsd <= 0 || !Number.isFinite(limitPct) || limitPct <= 0) {
    return UNAVAILABLE_RESULT(input, [...new Set(problems)], signals, asOf);
  }

  const params = modelToParams(model);
  const fraction = exitCostFraction(params, sizeUsd, liquidity);
  if (fraction === null) {
    problems.push('The model could not produce a finite cost for this size and liquidity.');
    return UNAVAILABLE_RESULT(input, [...new Set(problems)], signals, asOf);
  }

  const exitCostPct = fraction * 100;
  const stressDrops = input.stressDrops ?? [0.3, 0.5];
  const stress: StressPoint[] = [];
  for (const dropPct of stressDrops) {
    const stressedFraction = exitCostFraction(params, sizeUsd, liquidity * (1 - dropPct));
    if (stressedFraction === null) {
      problems.push(`The ${Math.round(dropPct * 100)}% liquidity-drop scenario could not be computed.`);
      continue;
    }
    const stressedPct = stressedFraction * 100;
    stress.push({ dropPct, exitCostPct: stressedPct, verdict: verdictFor(stressedPct, limitPct) });
  }

  return {
    mint: snapshot.mint,
    sizeUsd,
    limitPct,
    exitCostPct,
    exitCostUsd: (exitCostPct / 100) * sizeUsd,
    maxSafeSizeUsd: maxSafeSizeUsd(params, liquidity, limitPct),
    verdict: verdictFor(exitCostPct, limitPct),
    stress,
    signals,
    model,
    asOf,
    problems: [...new Set(problems)],
  };
}
