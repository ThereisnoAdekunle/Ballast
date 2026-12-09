/** One-off probe: verify getSignaturesForAddress(mentions) + getTransaction(jsonParsed) shapes. */
import { env } from '../data/env.js';

const RPC = env.solanaRpcUrl;
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

async function rpc<T>(method: string, params: unknown[]): Promise<T> {
  // Retry 429s with backoff — the endpoint throttles per-method.
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(RPC, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    });
    const body = (await res.json()) as { result?: T; error?: { code?: number } };
    if (body.error?.code === 429 && attempt < 4) {
      await new Promise((resolve) => setTimeout(resolve, 3000 * (attempt + 1)));
      continue;
    }
    if (body.error) throw new Error(`${method}: ${JSON.stringify(body.error)}`);
    return body.result as T;
  }
}

async function main() {
  // Derive a real holder from chain data, never from memory: take recent transactions
  // that mention the mint and pick an owner of its token balances.
  const mintSigs = await rpc<{ signature: string }[]>('getSignaturesForAddress', [
    BONK,
    { limit: 3, commitment: 'confirmed' },
  ]);
  let wallet: string | undefined;
  for (const sig of mintSigs) {
    const tx = await rpc<{
      meta: { postTokenBalances?: { owner: string; mint: string }[] | null };
    }>('getTransaction', [sig.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);
    wallet = tx.meta?.postTokenBalances?.find((b) => b.mint === BONK)?.owner;
    if (wallet) break;
  }
  if (!wallet) throw new Error('no BONK holder found in recent mint transactions');
  console.log('probe wallet (owner in recent BONK tx):', wallet);

  const sigs = await rpc<
    { signature: string; blockTime: number | null; err: unknown | null }[]
  >('getSignaturesForAddress', [wallet, { limit: 5, commitment: 'confirmed', mentions: [BONK] }]);
  console.log('signatures with mentions filter:', sigs.length, 'first:', sigs[0]?.signature.slice(0, 16));
  if (sigs.length === 0) {
    console.log('no sigs for this address; probe done (mentions filter accepted).');
    return;
  }

  const tx = await rpc<{
    meta: {
      err: unknown;
      preTokenBalances: { owner: string; mint: string; uiTokenAmount: { amount: string; decimals: number } }[];
      postTokenBalances: { owner: string; mint: string; uiTokenAmount: { amount: string; decimals: number } }[];
    };
    transaction: { message: { accountKeys: string[] } };
  }>('getTransaction', [sigs[0]?.signature, { encoding: 'jsonParsed', maxSupportedTransactionVersion: 0 }]);

  const meta = tx.meta;
  console.log('tx err:', meta.err);
  console.log('pre balances count:', meta.preTokenBalances.length, 'post count:', meta.postTokenBalances.length);
  const bonkPre = meta.preTokenBalances.filter((b) => b.mint === BONK);
  const bonkPost = meta.postTokenBalances.filter((b) => b.mint === BONK);
  console.log('pre BONK entries:', bonkPre.length, 'post BONK entries:', bonkPost.length);
  console.log('sample pre entry keys:', Object.keys(meta.preTokenBalances[0] ?? {}));
  const owned = bonkPost.filter((b) => b.owner === wallet);
  console.log('post entries owned by probe wallet:', owned.length, 'amount:', owned[0]?.uiTokenAmount.amount);
  console.log('accountKeys count:', tx.transaction.message.accountKeys.length);
  console.log('PROBE OK');
}

main().catch((error: unknown) => {
  console.error('PROBE FAIL:', error instanceof Error ? error.message : String(error));
  process.exit(1);
});