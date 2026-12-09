/** Times getTransaction latency against the live RPC for one wallet's recent sigs. */
import { env } from '../data/env.js';

const RPC = env.solanaRpcUrl;
const WALLET = '8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

interface SigEntry {
 signature: string;
 blockTime: number | null;
 err: unknown | null;
}

async function rpc<T>(method: string, params: unknown[]): Promise<{ result?: T; error?: { code: number; message: string } }> {
 const res = await fetch(RPC, {
 method: 'POST',
 headers: { 'content-type': 'application/json' },
 body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
 });
 return (await res.json()) as { result?: T; error?: { code: number; message: string } };
}

const t0 = Date.now();
const sigRes = await rpc<SigEntry[]>('getSignaturesForAddress', [
 WALLET,
 { limit: 30, commitment: 'confirmed', mentions: [BONK] },
]);
const sigs = sigRes.result ?? [];
console.log(`getSignaturesForAddress: ${sigs.length} sigs in ${Date.now() - t0}ms`);

const live = sigs.filter((s) => s.err === null);
console.log(`live sigs: ${live.length}`);

// Sequential timing first (no throttling from our own concurrency).
let ok = 0;
let throttled = 0;
let failed = 0;
const perCallMs: number[] = [];
for (const entry of live.slice(0, 10)) {
 const a = Date.now();
 const body = await rpc<unknown>('getTransaction', [
 entry.signature,
 { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 },
 ]);
 const ms = Date.now() - a;
 perCallMs.push(ms);
 if (body.error) {
 if (body.error.code === 429) throttled += 1;
 else failed += 1;
 console.log(`  ${entry.signature.slice(0, 12)}: error ${body.error.code} in ${ms}ms`);
 } else {
 ok += 1;
 }
}
const avg = perCallMs.length ? Math.round(perCallMs.reduce((a, b) => a + b, 0) / perCallMs.length) : 0;
console.log(`sequential getTransaction x${live.slice(0, 10).length}: ok=${ok} throttled=${throttled} other=${failed} max=${Math.max(...perCallMs)}ms avg=${avg}ms`);

// Now a concurrent burst of 3, like the scanner does.
const burst = live.slice(0, 9);
const a2 = Date.now();
const results = await Promise.all(
 burst.map((entry) =>
 rpc<unknown>('getTransaction', [entry.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]),
 ),
);
const burstMs = Date.now() - a2;
const throttledBurst = results.filter((r) => r.error?.code === 429).length;
const okBurst = results.filter((r) => !r.error).length;
console.log(`burst of ${burst.length} concurrent: ok=${okBurst} throttled=${throttledBurst} in ${burstMs}ms`);
console.log(`total elapsed: ${Date.now() - t0}ms`);