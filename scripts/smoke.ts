// Read-only smoke test: prices a token, runs the guard at dust size, prints the decision.
// No transaction is built or signed. Usage: npx tsx scripts/smoke.ts <mint> [sizeUsd]
import { env } from '../data/env.js';

const mint = process.argv[2];
const size = Number(process.argv[3] ?? 1);
if (!mint) { console.error('usage: smoke.ts <mint> [sizeUsd]'); process.exit(1); }

const base = `http://localhost:${env.port}`;
const t0 = Date.now();
async function main() {
  const health = await fetch(`${base}/api/health`).then((r) => r.json());
  console.log('health', health.mode, health.rpcHost);
  const guard = await fetch(`${base}/api/swap/guard/${mint}?size=${size}&limit=2`).then((r) => r.json());
  console.log('elapsed ms', Date.now() - t0);
  console.log('verdict', guard?.assessment?.verdict);
  console.log('exitCostPct', guard?.assessment?.exitCostPct);
  console.log('guard', guard?.guard?.decision, guard?.guard?.reason);
  console.log('quoteCostPct', guard?.quote?.quoteCostPct);
}
main().catch((e) => { console.error('FAILED', e?.message ?? e); process.exit(1); });