/**
 * Held-out backtest for the exit-cost model.
 *
 * npx tsx scripts/backtest.ts --smoke
 * npx tsx scripts/backtest.ts <mint> [<mint> ...] [--sizes 500,1000,2500,5000,10000]
 * npx tsx scripts/backtest.ts --from-model
 *
 * The live quote ladder is split per token: alternating sizes are used to FIT, the others are
 * held out and PREDICTED. A model that has only ever seen the points it was fitted on proves
 * nothing, so every number this script reports comes from a size the fit did not see.
 *
 * Three predictors are compared on the same held-out points:
 *   1. per-token fit  — refitted on that token's fit sizes only (the best case)
 *   2. global fit     — one power law fitted across every token's fit sizes (what ships)
 *   3. shipped model  — data/model.json, fitted earlier on different data (out-of-time)
 *
 * Reported error is absolute percentage points of exit cost, plus how often the model's verdict
 * (CLEAR / WARN / BLOCK at a 2% limit) agrees with the verdict implied by the real quote.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { calibrate, exitCostFraction, type CalibrationPoint, type ModelParams } from '../core/exitModel.js';
import { verdictFor } from '../core/engine.js';
import type { Verdict } from '../core/types.js';
import { getOrder, getTokenSnapshot, hasCoinGeckoKey, USDC_DECIMALS, USDC_MINT } from '../data/index.js';
import { errorMessage } from '../data/errors.js';
import { toBaseUnits } from '../data/jupiter.js';
import { readStoredModel } from '../data/model.js';

const SMOKE_MINTS = [
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // BONK
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', // WIF
  '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr', // POPCAT
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSbKedZNsDvCN', // JUP
];

const DEFAULT_SIZES = [500, 1_000, 2_500, 5_000, 10_000];
const LIMIT_PCT = 2;

interface Observation {
  mint: string;
  symbol: string;
  liquidityUsd: number;
  sizeUsd: number;
  costPct: number;
  /** Position in the sorted ladder: odd indices fit, even indices are held out. */
  heldOut: boolean;
}

interface Predictor {
  name: string;
  /** Returns predicted cost in percent, or null when the predictor cannot answer. */
  predict: (observation: Observation) => number | null;
}

interface Metrics {
  points: number;
  maePct: number | null;
  medianAbsErrorPct: number | null;
  medianRelativeError: number | null;
  within25Pct: number | null;
  verdictAgreement: number | null;
}

function median(values: number[]): number | null {
  if (values.length === 0) return null;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  const low = sorted[middle - 1];
  const high = sorted[middle];
  const value = sorted.length % 2 === 0 && low !== undefined && high !== undefined
    ? (low + high) / 2
    : high;
  return value ?? null;
}

function round(value: number | null, digits = 4): number | null {
  return value === null ? null : Number(value.toFixed(digits));
}

function metricsFor(predictor: Predictor, heldOut: Observation[]): Metrics {
  const errors: number[] = [];
  const relatives: number[] = [];
  let within = 0;
  let verdictsMatch = 0;
  let verdictsCompared = 0;

  for (const observation of heldOut) {
    const predicted = predictor.predict(observation);
    if (predicted === null || !Number.isFinite(predicted)) continue;
    const error = Math.abs(predicted - observation.costPct);
    errors.push(error);
    if (observation.costPct > 0.05) {
      relatives.push(error / observation.costPct);
    }
    if (error <= Math.max(0.25 * observation.costPct, 0.25)) within += 1;

    const predictedVerdict: Verdict = verdictFor(predicted, LIMIT_PCT);
    const quotedVerdict: Verdict = verdictFor(observation.costPct, LIMIT_PCT);
    verdictsCompared += 1;
    if (predictedVerdict === quotedVerdict) verdictsMatch += 1;
  }

  if (errors.length === 0) {
    return {
      points: 0,
      maePct: null,
      medianAbsErrorPct: null,
      medianRelativeError: null,
      within25Pct: null,
      verdictAgreement: null,
    };
  }

  return {
    points: errors.length,
    maePct: round(errors.reduce((sum, value) => sum + value, 0) / errors.length),
    medianAbsErrorPct: round(median(errors)),
    medianRelativeError: round(median(relatives)),
    within25Pct: round(within / errors.length, 3),
    verdictAgreement: verdictsCompared === 0 ? null : round(verdictsMatch / verdictsCompared, 3),
  };
}

function formatMetrics(metrics: Metrics): string {
  const parts = [
    `${metrics.points} pts`,
    `MAE ${metrics.maePct === null ? 'n/a' : `${metrics.maePct.toFixed(2)} pts`}`,
    `median ${metrics.medianAbsErrorPct === null ? 'n/a' : `${metrics.medianAbsErrorPct.toFixed(2)} pts`}`,
    `within ±25% ${metrics.within25Pct === null ? 'n/a' : `${Math.round(metrics.within25Pct * 100)}%`}`,
    `verdict match ${metrics.verdictAgreement === null ? 'n/a' : `${Math.round(metrics.verdictAgreement * 100)}%`}`,
  ];
  return parts.join(' · ');
}

function classPredictor(name: string, params: ModelParams | null): Predictor {
  return {
    name,
    predict: (observation) => {
      if (params === null) return null;
      const fraction = exitCostFraction(params, observation.sizeUsd, observation.liquidityUsd);
      return fraction === null ? null : fraction * 100;
    },
  };
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const smoke = args.includes('--smoke');
  const fromModel = args.includes('--from-model');
  const sizesIndex = args.findIndex((arg) => arg === '--sizes');
  const sizesRaw = sizesIndex >= 0 ? args[sizesIndex + 1] : undefined;
  const sizes =
    sizesRaw === undefined
      ? DEFAULT_SIZES
      : sizesRaw
          .split(',')
          .map((part) => Number(part.trim()))
          .filter((value) => Number.isFinite(value) && value > 0)
          .sort((a, b) => a - b);

  if (!hasCoinGeckoKey()) {
    console.error('COINGECKO_API_KEY is not set; the backtest needs live prices and liquidity.');
    process.exitCode = 1;
    return;
  }
  if (sizes.length < 4) {
    console.error('Need at least 4 sizes so there is a held-out split. e.g. --sizes 500,1000,2500,5000,10000');
    process.exitCode = 1;
    return;
  }

  let targets = args.filter((arg) => !arg.startsWith('--') && !/^[\d,.]+$/.test(arg));
  if (fromModel && targets.length === 0) {
    const stored = await readStoredModel();
    targets = stored ? [...new Set(stored.samples.map((sample) => sample.mint))] : [];
  }
  if (targets.length === 0 && smoke) targets = SMOKE_MINTS;
  if (targets.length === 0) {
    console.error('Pass at least one mint, --smoke, or --from-model.');
    process.exitCode = 1;
    return;
  }

  const observations: Observation[] = [];
  const skipped: { mint: string; reason: string }[] = [];

  for (const mint of targets) {
    try {
      const snapshot = await getTokenSnapshot(mint);
      const price = snapshot.priceUsd.value;
      const liquidity = snapshot.liquidityUsd.value;
      const decimals = snapshot.decimals.value;
      const symbol = snapshot.symbol.value ?? mint.slice(0, 6);
      if (!price || !liquidity || decimals === null) {
        skipped.push({ mint, reason: 'price, liquidity or decimals unavailable' });
        continue;
      }

      const quoted: { sizeUsd: number; costPct: number }[] = [];
      for (const sizeUsd of sizes) {
        if (sizeUsd >= liquidity) {
          console.log(`  ${symbol} $${sizeUsd}: skipped, larger than pool depth`);
          continue;
        }
        try {
          const order = await getOrder({
            inputMint: mint,
            outputMint: USDC_MINT,
            amount: toBaseUnits(sizeUsd / price, decimals),
            slippageBps: 50,
          });
          const outUsd = Number(order.outAmount) / 10 ** USDC_DECIMALS;
          if (!Number.isFinite(outUsd) || outUsd <= 0) throw new Error('empty outAmount');
          quoted.push({ sizeUsd, costPct: Math.max(0, (1 - outUsd / sizeUsd) * 100) });
        } catch (error) {
          console.log(`  ${symbol} $${sizeUsd}: quote failed — ${errorMessage(error)}`);
        }
      }

      // Sorted by size, alternating indices create the split. Both halves always see the
      // small and large end of the ladder so neither is asked to extrapolate.
      quoted.sort((a, b) => a.sizeUsd - b.sizeUsd);
      if (quoted.length < 4) {
        skipped.push({ mint, reason: `only ${quoted.length} usable quotes (need 4)` });
        continue;
      }
      quoted.forEach((point, index) => {
        observations.push({
          mint,
          symbol,
          liquidityUsd: liquidity,
          sizeUsd: point.sizeUsd,
          costPct: point.costPct,
          heldOut: index % 2 === 0,
        });
      });
      console.log(
        `${symbol}: ${quoted.length} quotes, depth $${Math.round(liquidity).toLocaleString('en-US')}, ` +
          `${quoted.map((point) => `${point.sizeUsd}:${point.costPct.toFixed(2)}%`).join(' ')}`,
      );
    } catch (error) {
      skipped.push({ mint, reason: errorMessage(error) });
    }
  }

  const heldOut = observations.filter((observation) => observation.heldOut);
  if (heldOut.length === 0) {
    console.error('No held-out points; nothing to score.');
    process.exitCode = 1;
    return;
  }

  // 1. Per-token fit on that token's fit sizes only.
  const perTokenFits = new Map<string, ModelParams | null>();
  const byMint = new Map<string, Observation[]>();
  for (const observation of observations) {
    const list = byMint.get(observation.mint) ?? [];
    list.push(observation);
    byMint.set(observation.mint, list);
  }
  for (const [mint, list] of byMint) {
    const points: CalibrationPoint[] = list
      .filter((observation) => !observation.heldOut)
      .map((observation) => ({
        sizeUsd: observation.sizeUsd,
        liquidityUsd: observation.liquidityUsd,
        costFraction: observation.costPct / 100,
      }));
    perTokenFits.set(mint, calibrate(points));
  }

  const perToken: Predictor = {
    name: 'per-token fit',
    predict: (observation) => {
      const params = perTokenFits.get(observation.mint) ?? null;
      const fraction = params ? exitCostFraction(params, observation.sizeUsd, observation.liquidityUsd) : null;
      return fraction === null ? null : fraction * 100;
    },
  };

  // 2. One global fit across every token's fit sizes.
  const globalPoints: CalibrationPoint[] = observations
    .filter((observation) => !observation.heldOut)
    .map((observation) => ({
      sizeUsd: observation.sizeUsd,
      liquidityUsd: observation.liquidityUsd,
      costFraction: observation.costPct / 100,
    }));
  const globalParams = calibrate(globalPoints);
  const globalPredictor = classPredictor('global fit', globalParams);

  // 3. The model currently shipped in data/model.json.
  const stored = await readStoredModel();
  const shippedParams: ModelParams | null = stored
    ? { coefficient: stored.coefficient, exponent: stored.exponent }
    : null;
  const shippedPredictor = classPredictor('shipped model', shippedParams);

  const predictors = [perToken, globalPredictor, shippedPredictor];
  const results = predictors.map((predictor) => ({
    name: predictor.name,
    metrics: metricsFor(predictor, heldOut),
  }));

  console.log('\nHeld-out results (every point below was NOT used in the fit that predicted it):');
  for (const result of results) {
    console.log(`  ${result.name.padEnd(16)} ${formatMetrics(result.metrics)}`);
  }
  if (globalParams) {
    console.log(
      `\nglobal fit: cost = ${globalParams.coefficient.toFixed(6)} * (size / depth) ^ ${globalParams.exponent.toFixed(4)}`,
    );
  } else {
    console.log('\nglobal fit failed: not enough usable fit points.');
  }

  console.log('\nPer-token held-out error (global fit):');
  for (const [mint, list] of byMint) {
    const tokenHeldOut = list.filter((observation) => observation.heldOut);
    const tokenMetrics = metricsFor(globalPredictor, tokenHeldOut);
    const symbol = list[0]?.symbol ?? mint.slice(0, 6);
    console.log(`  ${symbol.padEnd(12)} ${formatMetrics(tokenMetrics)}`);
  }

  if (skipped.length > 0) {
    console.log('\nSkipped:');
    for (const entry of skipped) {
      console.log(`  ${entry.mint} — ${entry.reason}`);
    }
  }

  const dir = path.resolve(process.cwd(), 'backtest');
  await mkdir(dir, { recursive: true });

  const report = {
    version: 1,
    ranAt: new Date().toISOString(),
    limitPct: LIMIT_PCT,
    sizes,
    sources: {
      liquidity: 'CoinGecko onchain token snapshot (primary pool reserve, USD)',
      quotes: 'Jupiter v2 /order, token -> USDC, slippageBps 50',
      note:
        'Cost compares a Jupiter route price with CoinGecko pool price, so it includes any spread between the two sources.',
    },
    split: {
      method: 'sizes sorted ascending, even indices held out, odd indices used to fit',
      observations: observations.length,
      heldOut: heldOut.length,
    },
    predictors: results,
    globalFit: globalParams,
    shippedModel: stored
      ? { fittedAt: stored.fittedAt, coefficient: stored.coefficient, exponent: stored.exponent }
      : null,
    perToken: [...byMint.entries()].map(([mint, list]) => ({
      mint,
      symbol: list[0]?.symbol ?? null,
      liquidityUsd: list[0]?.liquidityUsd ?? null,
      heldOut: metricsFor(globalPredictor, list.filter((observation) => observation.heldOut)),
    })),
    skipped,
  };

  const reportFile = path.join(dir, 'report.json');
  await writeFile(reportFile, `${JSON.stringify(report, null, 2)}\n`, 'utf8');

  const csvLines = ['mint,symbol,liquidityUsd,sizeUsd,heldOut,quotedPct,predictedPct,absErrorPct'];
  for (const observation of observations) {
    const predicted = globalPredictor.predict(observation);
    const error = predicted === null ? null : Math.abs(predicted - observation.costPct);
    csvLines.push(
      [
        observation.mint,
        observation.symbol,
        observation.liquidityUsd.toFixed(2),
        observation.sizeUsd,
        observation.heldOut ? 'yes' : 'no',
        observation.costPct.toFixed(4),
        predicted === null ? '' : predicted.toFixed(4),
        error === null ? '' : error.toFixed(4),
      ].join(','),
    );
  }
  const csvFile = path.join(dir, 'quotes.csv');
  await writeFile(csvFile, `${csvLines.join('\n')}\n`, 'utf8');

  console.log(`\nWrote ${path.relative(process.cwd(), reportFile)} and ${path.relative(process.cwd(), csvFile)}`);
  console.log(
    'A weak result is still a result: report it in the README rather than tuning the split until it looks good.',
  );
}

main().catch((error: unknown) => {
  console.error(`backtest failed: ${errorMessage(error)}`);
  process.exitCode = 1;
});