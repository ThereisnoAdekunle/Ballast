/**
 * Prints live CoinGecko prices for every mint in data/model.json,
 * so stored sample data can be checked against the real API.
 * npx tsx scripts/verify.ts
 */
import { readFile } from 'node:fs/promises';

async function main(): Promise<void> {
 const model = JSON.parse(await readFile('data/model.json', 'utf8')) as {
   samples: { mint: string; symbol: string | null }[];
 };
 if (model.samples.length === 0) { console.error('No samples in data/model.json'); process.exitCode = 1; return; }
 const ids = [...new Set(model.samples.map((s) => s.mint))];
 const res = await fetch(`https://api.coingecko.com/api/v3/simple/price?ids=${ids.join(',')}&vs_currencies=usd`);
 if (!res.ok) { console.error(`CoinGecko ${res.status}`); process.exitCode = 1; return; }
 const body = (await res.json()) as Record<string, Record<string, number>>;
 for (const sample of model.samples) {
  const live = body[sample.mint]?.usd ?? null;
  console.log(`${sample.symbol ?? sample.mint}: live=$${live === null ? 'Unavailable' : live.toFixed(2)}`);
 }
}
main().catch((e) => { console.error(e); process.exitCode = 1; });