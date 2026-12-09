/**
 * Phase 0 probe. Pulls every input the roadmap depends on, straight from the live APIs, and
 * prints it with its source and timestamp. Nothing is estimated or filled in.
 *
 *   npx tsx scripts/probe.ts <mint> [<mint> ...] [--save]
 *   npx tsx scripts/probe.ts --smoke
 *
 * --save records the snapshot and a $1,000 sell quote into data/samples/ for demo mode.
 * Without --save nothing is written.
 */
import { mkdir, readdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { QuoteResult, Sourced, TokenSnapshot } from '../core/types.js';
import { env, hasCoinGeckoKey, getTokenSnapshot, getOrder, USDC_MINT, USDC_DECIMALS } from '../data/index.js';
import { errorMessage } from '../data/errors.js';
import { toBaseUnits } from '../data/jupiter.js';

/** Known, liquid tokens: a smoke test for the plumbing, not a long-tail sample. */
const SMOKE_MINTS = [
  'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', // BONK
  'EKpQGSJtjMFqKZ9KQanSqYXRcF8fBopzLHYxdM65zcjm', // WIF
  '7GCihgDB8fe6KNjn2MYtkzZcRjQy3t9GHdC8uHYmW2hr', // POPCAT
  'JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN', // JUP
];

const QUOTE_SIZE_USD = 1_000;

const usd = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
});
const pct = new Intl.NumberFormat('en-US', { maximumFractionDigits: 2 });

function showNumber(source: Sourced<number>, format: (value: number) => string): string {
  if (source.value === null) return `unavailable — ${source.note ?? 'no value'} [${source.source}]`;
  return `${format(source.value)} [${source.source} @ ${source.fetchedAt}]${source.note ? ` — ${source.note}` : ''}`;
}

function showText(source: Sourced<string | null>): string {
  if (source.value === null) {
    return source.note ? `${source.note} [${source.source}]` : 'unavailable';
  }
  return `${source.value} [${source.source} @ ${source.fetchedAt}]`;
}

function printSnapshot(snapshot: TokenSnapshot): void {
  console.log(`\n=== ${snapshot.symbol.value ?? '?'} — ${snapshot.mint}`);
  console.log(`name             ${snapshot.name.value ?? 'unavailable'}`);
  console.log(`price            ${showNumber(snapshot.priceUsd, (v) => `$${v.toPrecision(6)}`)}`);
  console.log(`supply           ${showNumber(snapshot.supply, (v) => v.toLocaleString('en-US'))}`);
  console.log(`liquidity        ${showNumber(snapshot.liquidityUsd, (v) => usd.format(v))}`);
  console.log(`24h volume       ${showNumber(snapshot.volume24hUsd, (v) => usd.format(v))}`);
  console.log(`pool age         ${showNumber(snapshot.poolAgeDays, (v) => `${pct.format(v)} days`)}`);
  console.log(`pools returned   ${showNumber(snapshot.poolCount, String)}`);
  console.log(`mint authority   ${showText(snapshot.mintAuthority)}`);
  console.log(`freeze authority ${showText(snapshot.freezeAuthority)}`);
  console.log(`top 10 accounts  ${showNumber(snapshot.top10HolderPct, (v) => `${pct.format(v)}% of supply`)}`);
  if (snapshot.primaryPool.value) {
    const pool = snapshot.primaryPool.value;
    console.log(`primary pool     ${pool.dex} ${pool.address} created ${pool.createdAt}`);
    console.log(`quote token      ${pool.quoteTokenMint || 'unresolved'} @ ${pool.quoteTokenPriceUsd ?? 'n/a'} USD`);
  }
  console.log(`coingecko id     ${snapshot.coingeckoId.value ?? 'none'}`);
  if (snapshot.problems.length > 0) {
    console.log('problems:');
    for (const problem of snapshot.problems) console.log(`  - ${problem}`);
  }
}

async function quoteExit(snapshot: TokenSnapshot): Promise<QuoteResult | null> {
  const price = snapshot.priceUsd.value;
  const decimals = snapshot.decimals.value;
  if (!price || decimals === null) {
    console.log('quote            skipped — price or decimals unavailable');
    return null;
  }

  const tokenAmount = QUOTE_SIZE_USD / price;
  const fetchedAt = new Date().toISOString();
  const order = await getOrder({
    inputMint: snapshot.mint,
    outputMint: USDC_MINT,
    amount: toBaseUnits(tokenAmount, decimals),
    slippageBps: 100,
  });

  const outUsd = Number(order.outAmount) / 10 ** USDC_DECIMALS;
  const cost = Math.max(0, (1 - outUsd / QUOTE_SIZE_USD) * 100);

  console.log(
    `quote $1,000     ${pct.format(cost)}% implied exit cost (out ${usd.format(outUsd)}; router ${order.router ?? 'n/a'})`,
  );
  if (order.priceImpactPct !== undefined) {
    console.log(`priceImpactPct   ${String(order.priceImpactPct)} (raw field, V2)`);
  } else {
    console.log('priceImpactPct   absent — computing cost from outAmount vs spot');
  }

  return {
    inputMint: snapshot.mint,
    outputMint: USDC_MINT,
    inAmount: order.inAmount,
    outAmount: order.outAmount,
    router: order.router ?? null,
    impliedExitCostPct: cost,
    outUsd,
    requestedSizeUsd: QUOTE_SIZE_USD,
    fetchedAt,
  };
}

async function saveSample(snapshot: TokenSnapshot, quote: QuoteResult | null): Promise<void> {
  const dir = path.resolve(process.cwd(), 'data/samples');
  await mkdir(dir, { recursive: true });
  const file = path.join(dir, `${snapshot.mint}.json`);
  const payload = {
    kind: 'tailguard-sample',
    recordedAt: new Date().toISOString(),
    note: 'Recorded from live APIs by scripts/probe.ts. Used by demo mode; not synthesised.',
    snapshot,
    quote,
  };
  await writeFile(file, `${JSON.stringify(payload, null, 2)}\n`, 'utf8');

  const files = (await readdir(dir)).filter((name) => name.endsWith('.json') && name !== 'manifest.json');
  const entries = await Promise.all(
    files.map(async (name) => {
      const raw = await readFile(path.join(dir, name), 'utf8');
      const parsed = JSON.parse(raw) as { snapshot?: TokenSnapshot; recordedAt?: string };
      return {
        file: name,
        mint: parsed.snapshot?.mint ?? name.replace(/\.json$/, ''),
        symbol: parsed.snapshot?.symbol.value ?? null,
        recordedAt: parsed.recordedAt ?? null,
      };
    }),
  );
  await writeFile(path.join(dir, 'manifest.json'), `${JSON.stringify({ entries }, null, 2)}\n`, 'utf8');
  console.log(`saved            ${path.relative(process.cwd(), file)}`);
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const save = args.includes('--save');
  const smoke = args.includes('--smoke');
  const mints = args.filter((arg) => !arg.startsWith('--'));

  if (!hasCoinGeckoKey()) {
    console.error('COINGECKO_API_KEY is not set. Copy .env.example to .env and add your key.');
    process.exitCode = 1;
    return;
  }

  console.log(`CoinGecko plan: ${env.coingeckoPlan}; RPC: ${new URL(env.solanaRpcUrl).host}; Jupiter: ${env.jupiterApiKey ? 'keyed' : 'keyless (throttled)'}`);
  console.log(`time: ${new Date().toISOString()}`);

  const targets = mints.length > 0 ? mints : smoke ? SMOKE_MINTS : [];
  if (targets.length === 0) {
    console.error('Pass at least one mint: npx tsx scripts/probe.ts <mint> [<mint> ...] (or --smoke)');
    process.exitCode = 1;
    return;
  }
  if (mints.length === 0) {
    console.log('No mints given; running the smoke list of well-known tokens (not a long-tail sample).');
  }

  for (const mint of targets) {
    try {
      const snapshot = await getTokenSnapshot(mint);
      printSnapshot(snapshot);
      const quote = await quoteExit(snapshot);
      if (save) await saveSample(snapshot, quote);
    } catch (error) {
      console.error(`\n=== ${mint}\nFAILED: ${errorMessage(error)}`);
      if (error instanceof Error && 'detail' in error && error.detail) {
        console.error(`detail: ${String(error.detail)}`);
      }
      process.exitCode = 1;
    }
  }
}

await main();
