/**
 * Fits the exit-cost model to real Jupiter quotes and writes data/model.json.
 *
 *   npx tsx scripts/calibrate.ts <mint> [<mint> ...]
 *   npx tsx scripts/calibrate.ts --smoke
 *
 * For each token we quote a sell at several fractions of measured pool liquidity, compute the
 * implied cost (1 - proceeds / spot value), and fit cost = a * (size / liquidity) ^ b by least
 * squares in log space. The artifact records every quote so the fit can be audited.
 *
 * The cost being fitted compares a Jupiter route price with CoinGecko's pool price, so it also
 * carries any spread between those two sources. That is disclosed in data/model.json and in the
 * app's model note; it is not hidden inside the coefficient.
 */
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { StoredCalibrationPoint, StoredCalibrationSample, StoredModel } from '../data/model.js';
import { getOrder, getTokenSnapshot, hasCoinGeckoKey, USDC_DECIMALS, USDC_MINT } from '../data/index.js';
import { errorMessage } from '../data/errors.js';
import { toBaseUnits } from '../data/jupiter.js';
import { calibrate, exitCostFraction, type CalibrationPoint } from '../core/exitModel.js';

const SMOKE_MINTS = [
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // BONK
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', // WIF
  '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr', // POPCAT
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSbKedZNsDvCN', // JUP
];

/** Fractions of pool liquidity to quote. Spread across the range so the slope is identifiable. */
const SIZE_FRACTIONS = [0.0025, 0.005, 0.01, 0.02, 0.05];
const MIN_SIZE_USD = 50;
const MAX_SIZE_USD = 100_000;
const MIN_FIT_POINTS = 6;

function median(values: number[]): number {
  if (values.length === 0) return Number.NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 === 0 ? (sorted[middle - 1]! + sorted[middle]!) / 2 : sorted[middle]!;
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const smoke = args.includes('--smoke');
  const mints = args.filter((arg) => !arg.startsWith('--'));

  if (!hasCoinGeckoKey()) {
    console.error('COINGECKO_API_KEY is not set; the model needs live prices and liquidity.');
    process.exitCode = 1;
    return;
  }

  const targets = mints.length > 0 ? mints : smoke ? SMOKE_MINTS : [];
  if (targets.length === 0) {
    console.error('Pass at least one mint (or --smoke): npx tsx scripts/calibrate.ts <mint>');
    process.exitCode = 1;
    return;
  }

  const samples: StoredCalibrationSample[] = [];
  const points: CalibrationPoint[] = [];
  const fittedAt = new Date().toISOString();

  for (const mint of targets) {
    try {
      const snapshot = await getTokenSnapshot(mint);
      const price = snapshot.priceUsd.value;
      const liquidity = snapshot.liquidityUsd.value;
      const decimals = snapshot.decimals.value;
      if (!price || !liquidity || decimals === null) {
        console.error(`skip ${mint}: price, liquidity or decimals unavailable`);
        continue;
      }

      const sizes = [
        ...new Set(
          SIZE_FRACTIONS.map((fraction) =>
            Math.min(MAX_SIZE_USD, Math.max(MIN_SIZE_USD, Math.round(liquidity * fraction))),
          ),
        ),
      ];

      const quotes: StoredCalibrationPoint[] = [];
      for (const sizeUsd of sizes) {
        try {
          const order = await getOrder({
            inputMint: mint,
            outputMint: USDC_MINT,
            amount: toBaseUnits(sizeUsd / price, decimals),
            slippageBps: 50,
          });
          const outUsd = Number(order.outAmount) / 10 ** USDC_DECIMALS;
          if (!Number.isFinite(outUsd) || outUsd <= 0) continue;
          const costPct = Math.max(0, (1 - outUsd / sizeUsd) * 100);
          quotes.push({ sizeUsd, costPct, quotedAt: new Date().toISOString() });
          points.push({ sizeUsd, liquidityUsd: liquidity, costFraction: costPct / 100 });
          console.log(
            `${snapshot.symbol.value ?? mint}  $${sizeUsd.toLocaleString('en-US')} of $${Math.round(liquidity).toLocaleString('en-US')}  ->  ${costPct.toFixed(3)}%`,
          );
        } catch (error) {
          console.error(`  quote failed at $${sizeUsd}: ${errorMessage(error)}`);
        }
      }

      if (quotes.length > 0) {
        samples.push({
          mint,
          symbol: snapshot.symbol.value,
          liquidityUsd: liquidity,
          quotes,
        });
      }
    } catch (error) {
      console.error(`skip ${mint}: ${errorMessage(error)}`);
    }
  }

  if (points.length < MIN_FIT_POINTS) {
    console.error(`\nOnly ${points.length} usable quotes (need ${MIN_FIT_POINTS}). Model not written.`);
    process.exitCode = 1;
    return;
  }

  const params = calibrate(points);
  if (!params) {
    console.error('Fit failed: quotes did not produce a finite positive power law. Model not written.');
    process.exitCode = 1;
    return;
  }

  const errors = points.map((point) => {
    const fitted = exitCostFraction(params, point.sizeUsd, point.liquidityUsd);
    return fitted === null ? Number.NaN : Math.abs(fitted * 100 - point.costFraction * 100);
  });
  const finiteErrors = errors.filter((value) => Number.isFinite(value));

  const model: StoredModel = {
    version: 1,
    fittedAt,
    coefficient: params.coefficient,
    exponent: params.exponent,
    fit: {
      points: points.length,
      tokens: samples.length,
      medianAbsErrorPct: Number(median(finiteErrors).toFixed(4)),
      maxAbsErrorPct: Number(Math.max(...finiteErrors).toFixed(4)),
    },
    samples,
  };

  const dir = path.resolve(process.cwd(), 'data');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, 'model.json');
  await writeFile(file, `${JSON.stringify(model, null, 2)}\n`, 'utf8');

  console.log(`\ncost = ${params.coefficient.toFixed(6)} * (size / liquidity) ^ ${params.exponent.toFixed(4)}`);
  console.log(
    `fit: ${points.length} quotes, ${samples.length} tokens, median error ${model.fit.medianAbsErrorPct} pts, max ${model.fit.maxAbsErrorPct} pts`,
  );
  console.log(`wrote ${path.relative(process.cwd(), file)}`);
}

await main();
