import express, { type NextFunction, type Request, type Response } from 'express';
import { existsSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { TokenSnapshot } from '../core/types.js';
import { assessExitRisk } from '../core/engine.js';
import { guardSwap } from '../core/guard.js';
import { ConfigError, DataUnavailableError, demoMode, errorMessage, env, buildOrder, executeOrder, extractRoute, getOrder, getOnchainBasis, getTrendingPools, getTokenSnapshot, getWalletPortfolio, hasCoinGeckoKey, impliedExitCostPct, isLikelyAddress, listSamples, loadModel, loadSample, toBaseUnits, USDC_DECIMALS, USDC_MINT, type OnchainBasisResult, type RouteHop } from '../data/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const distDir = path.resolve(here, '../web/dist');

const DEFAULT_SIZE_USD = 1_000;
const DEFAULT_LIMIT_PCT = 2;

interface ResolvedSnapshot {
  snapshot: TokenSnapshot;
  demo: { recordedAt: string; note: string } | null;
}

/**
 * One place resolves where a snapshot comes from, so /token and /risk can never disagree about
 * which data the user is looking at. Returns null only when demo mode has no sample for the mint.
 */
async function resolveSnapshot(mint: string): Promise<ResolvedSnapshot | null> {
  if (demoMode()) {
    const sample = await loadSample(mint);
    if (!sample) return null;
    return {
      snapshot: sample.snapshot,
      demo: { recordedAt: sample.recordedAt, note: sample.note },
    };
  }
  return { snapshot: await getTokenSnapshot(mint), demo: null };
}

function positiveNumber(raw: unknown, fallback: number): number {
  const value = Number(raw);
  return Number.isFinite(value) && value > 0 ? value : fallback;
}


export function createApp(): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({ limit: '32kb' }));

  app.get('/api/health', async (_req, res) => {
    const demo = demoMode();
    res.json({
      ok: true,
      mode: demo ? 'demo' : 'live',
      demoNote: demo ? 'Serving recorded samples from data/samples/ — not live data.' : null,
      samples: demo ? await listSamples() : [],
      coingecko: { configured: hasCoinGeckoKey(), plan: env.coingeckoPlan },
      rpcHost: new URL(env.solanaRpcUrl).host,
      jupiter: { keyed: env.jupiterApiKey.length > 0 },
      time: new Date().toISOString(),
    });
  });

  /**
 * Mints the Check screen cycles through while idle. Live mode returns CoinGecko's trending
 * Solana pools (already ranked by trending activity); fields the response does not carry are
 * null, never invented. Demo mode rotates the recorded samples instead and says so.
 */
app.get('/api/trending', async (_req, res, next) => {
  const fetchedAt = new Date().toISOString();
  try {
    if (demoMode()) {
      const samples = await listSamples();
      res.json({
        mode: 'demo',
        note: 'Recorded samples from data/samples/ — not live trending data.',
        fetchedAt,
        entries: samples.map((sample) => ({
          mint: sample.mint,
          symbol: sample.symbol,
          volume24hUsd: null,
          buys24h: null,
          sells24h: null,
        })),
      });
      return;
    }
    const pools = await getTrendingPools('solana');
    res.json({
      mode: 'live',
      note: null,
      fetchedAt,
      entries: pools.map((pool) => ({
        mint: pool.mint,
        symbol: pool.symbol,
        volume24hUsd: pool.volume24hUsd,
        buys24h: pool.buys24h,
        sells24h: pool.sells24h,
      })),
    });
  } catch (error) {
    next(error);
  }
});

app.get('/api/samples', async (_req, res) => {
    res.json({ entries: await listSamples() });
  });

  app.get('/api/token/:mint', async (req, res, next) => {
    const mint = String(req.params.mint ?? '').trim();
    if (!isLikelyAddress(mint)) {
      res.status(400).json({ kind: 'invalid', error: 'That does not look like a Solana mint address.' });
      return;
    }

    try {
      const resolved = await resolveSnapshot(mint);
      if (!resolved) {
        res.status(404).json({
          kind: 'no_sample',
          error: 'No recorded sample for this mint.',
          detail: 'Run `npm run probe -- <mint> --save` with a CoinGecko key to record one.',
        });
        return;
      }
      res.json(resolved.demo ? { ...resolved.snapshot, demo: resolved.demo } : resolved.snapshot);
    } catch (error) {
      next(error);
    }
  });

  app.get('/api/risk/:mint', async (req, res, next) => {
    const mint = String(req.params.mint ?? '').trim();
    if (!isLikelyAddress(mint)) {
      res.status(400).json({ kind: 'invalid', error: 'That does not look like a Solana mint address.' });
      return;
    }

    const sizeUsd = positiveNumber(req.query.size, DEFAULT_SIZE_USD);
    const limitPct = positiveNumber(req.query.limit, DEFAULT_LIMIT_PCT);

    try {
      const resolved = await resolveSnapshot(mint);
      if (!resolved) {
        res.status(404).json({
          kind: 'no_sample',
          error: 'No recorded sample for this mint.',
          detail: 'Run `npm run probe -- <mint> --save` with a CoinGecko key to record one.',
        });
        return;
      }

      const assessment = assessExitRisk({
        snapshot: resolved.snapshot,
        sizeUsd,
        limitPct,
        model: await loadModel(),
      });

      res.json({
        assessment,
        snapshot: resolved.snapshot,
        demo: resolved.demo,
      });
    } catch (error) {
      next(error);
    }
  });

  /**
 * The swap guard: the model's verdict, a live Jupiter quote at the same size, and the decision
 * that combines them. The quote is asked for with no `taker`, so Jupiter returns no transaction
 * and nothing here can sign. Demo mode skips the quote rather than mixing recorded pool data with
 * a live price; the guard then decides from the model alone and says the quote was unavailable.
 */
app.get('/api/risk/:mint/curve', async (req, res, next) => {
 const mint = String(req.params.mint ?? '').trim();
 if (!isLikelyAddress(mint)) {
   res.status(400).json({ kind: 'invalid', error: 'That does not look like a Solana mint address.' });
   return;
 }
 const limitPct = positiveNumber(req.query.limit, DEFAULT_LIMIT_PCT);
 try {
   const resolved = await resolveSnapshot(mint);
   if (!resolved) { res.status(404).json({ kind: 'no_sample', error: 'No recorded sample for this mint.' }); return; }
   const liquidity = resolved.snapshot.liquidityUsd?.value ?? null;
   if (!liquidity || liquidity <= 0) { res.status(422).json({ kind: 'no_liquidity', error: 'Liquidity unavailable.' }); return; }
   const model = await loadModel();
   const fractions = [0.001, 0.0025, 0.005, 0.01, 0.02, 0.05];
   const points = fractions.map((fraction) => {
     const sizeUsd = Math.max(1, Math.round(liquidity * fraction));
     const assessment = assessExitRisk({ snapshot: resolved.snapshot, sizeUsd, limitPct, model });
     return { sizeUsd, fraction, exitCostPct: assessment.exitCostPct, verdict: assessment.verdict };
   });
   res.json({ mint, liquidityUsd: liquidity, limitPct, points, demo: resolved.demo });
 } catch (error) { next(error); }
 });

 app.get('/api/swap/guard/:mint', async (req, res, next) => {
 const mint = String(req.params.mint ?? '').trim();
 if (!isLikelyAddress(mint)) {
 res.status(400).json({ kind: 'invalid', error: 'That does not look like a Solana mint address.' });
 return;
 }

 const sizeUsd = positiveNumber(req.query.size, DEFAULT_SIZE_USD);
 const limitPct = positiveNumber(req.query.limit, DEFAULT_LIMIT_PCT);
 const confirmed = req.query.confirmed === '1' || req.query.confirmed === 'true';

 try {
 const resolved = await resolveSnapshot(mint);
 if (!resolved) {
 res.status(404).json({
 kind: 'no_sample',
 error: 'No recorded sample for this mint.',
 detail: 'Run `npm run probe -- <mint> --save` with a CoinGecko key to record one.',
 });
 return;
 }

 const { snapshot } = resolved;
 const assessment = assessExitRisk({
 snapshot,
 sizeUsd,
 limitPct,
 model: await loadModel(),
 });

 let quoteCostPct: number | null = null;
 let quoteNote: string | null = null;
 let route: RouteHop[] | null = null;
 let outAmount: string | null = null;

 const price = snapshot.priceUsd.value;
 const decimals = snapshot.decimals.value;
 if (resolved.demo) {
 quoteNote = 'Demo mode: no live Jupiter quote was requested, so the guard decides from the model alone.';
 } else if (!price || decimals === null) {
 quoteNote = 'A live quote needs a usable price and decimals for this token; one was missing.';
 } else {
 try {
 const order = await getOrder({
 inputMint: mint,
 outputMint: USDC_MINT,
 amount: toBaseUnits(sizeUsd / price, decimals),
 slippageBps: 50,
 });
 quoteCostPct = impliedExitCostPct(order.outAmount, sizeUsd, 1, USDC_DECIMALS);
 route = extractRoute(order);
 outAmount = order.outAmount;
 } catch (error) {
 quoteNote = `Jupiter could not quote this swap: ${errorMessage(error)}`;
 }
 }

 const guard = guardSwap({
 verdict: assessment.verdict,
 sizeUsd,
 limitPct,
 modelCostPct: assessment.exitCostPct,
 quoteCostPct,
 maxSafeSizeUsd: assessment.maxSafeSizeUsd,
 confirmed,
 });

 res.json({
 assessment,
 guard,
 quote: {
 inputMint: mint,
 outputMint: USDC_MINT,
 sizeUsd,
 quoteCostPct,
 /** Per-DEX route Jupiter chose; null when the response carried no usable plan. */
 route,
 /** USDC out of the quote in base units (6 decimals); null when no quote was produced. */
 outAmount,
 note: quoteNote,
 fetchedAt: new Date().toISOString(),
 },
 snapshot,
 demo: resolved.demo,
 });
 } catch (error) {
 next(error);
 }
});

app.post('/api/swap/prepare', async (req, res, next) => {
const body = (req.body ?? {}) as Record<string, unknown>;
const mint = String(body.mint ?? '').trim();
const taker = String(body.taker ?? '').trim();
if (!isLikelyAddress(mint) || !isLikelyAddress(taker)) {
res.status(400).json({ kind: 'invalid', error: 'That does not look like a Solana mint and wallet address.' });
return;
}

const sizeUsd = positiveNumber(body.sizeUsd, DEFAULT_SIZE_USD);
const limitPct = positiveNumber(body.limitPct, DEFAULT_LIMIT_PCT);
const confirmed = body.confirmed === true;

if (demoMode()) {
res.status(409).json({
kind: 'demo',
error: 'Demo mode serves recorded snapshots, so it will not build a live swap.',
detail: 'Add a CoinGecko key and unset BALLAST_DEMO to sign a real transaction.',
});
return;
}

try {
const snapshot = await getTokenSnapshot(mint);
const assessment = assessExitRisk({ snapshot, sizeUsd, limitPct, model: await loadModel() });

const price = snapshot.priceUsd.value;
const decimals = snapshot.decimals.value;
if (!price || decimals === null) {
res.status(422).json({
kind: 'unavailable',
error: 'A swap needs a usable price and decimals for this token; one was missing.',
});
return;
}

const amount = toBaseUnits(sizeUsd / price, decimals);
if (amount === '0') {
res.status(400).json({ kind: 'invalid', error: 'That size rounds to zero base units for this token.' });
return;
}

const order = await buildOrder({
inputMint: mint,
outputMint: USDC_MINT,
amount,
slippageBps: 50,
taker,
});

const quoteCostPct = impliedExitCostPct(order.outAmount, sizeUsd, 1, USDC_DECIMALS);
const guard = guardSwap({
verdict: assessment.verdict,
sizeUsd,
limitPct,
modelCostPct: assessment.exitCostPct,
quoteCostPct,
maxSafeSizeUsd: assessment.maxSafeSizeUsd,
confirmed,
});

const quote = {
inputMint: mint,
outputMint: USDC_MINT,
sizeUsd,
quoteCostPct,
note: null,
fetchedAt: new Date().toISOString(),
};

// Re-checked on the exact order that would be signed: the route can price worse than the quote
// the guard originally saw, or the verdict can have moved since.
if (guard.action !== 'allow') {
res.status(409).json({ kind: guard.action, error: guard.reason, assessment, guard, quote });
return;
}

res.json({
assessment,
guard,
quote,
order: {
transaction: order.transaction,
requestId: order.requestId,
inputMint: mint,
outputMint: USDC_MINT,
inAmount: order.inAmount,
outAmount: order.outAmount,
slippageBps: order.slippageBps ?? 50,
},
});
} catch (error) {
next(error);
}
});

const MAX_SIGNED_TRANSACTION_CHARS = 8_000;

app.post('/api/swap/execute', async (req, res, next) => {
const body = (req.body ?? {}) as Record<string, unknown>;
const signedTransaction = typeof body.signedTransaction === 'string' ? body.signedTransaction : '';
const requestId = typeof body.requestId === 'string' ? body.requestId : '';

if (
signedTransaction.length === 0 ||
signedTransaction.length > MAX_SIGNED_TRANSACTION_CHARS ||
!/^[A-Za-z0-9+/=]+$/.test(signedTransaction)
) {
res.status(400).json({ kind: 'invalid', error: 'That is not a base64 signed transaction.' });
return;
}
if (!/^[A-Za-z0-9._:-]{1,128}$/.test(requestId)) {
res.status(400).json({ kind: 'invalid', error: 'That is not a Jupiter request id.' });
return;
}

try {
const result = await executeOrder(signedTransaction, requestId);
res.json(result);
} catch (error) {
next(error);
}
});

app.get('/api/wallet/:address', async (req, res, next) => {
    const wallet = String(req.params.address ?? '').trim();
    if (!isLikelyAddress(wallet)) {
      res.status(400).json({ kind: 'invalid', error: 'That does not look like a Solana address.' });
      return;
    }

    if (demoMode()) {
      res.status(404).json({
        kind: 'no_sample',
        error: 'The wallet dashboard needs live data.',
        detail: 'It reads the wallet and prices each holding, so a recorded token sample cannot stand in for it. Unset BALLAST_DEMO with a CoinGecko key configured.',
      });
      return;
    }

    const limitPct = positiveNumber(req.query.limit, DEFAULT_LIMIT_PCT);
    try {
      const { portfolio, unassessedMints } = await getWalletPortfolio(wallet, { limitPct });
      res.json({ portfolio, unassessedMints });
    } catch (error) {
      next(error);
    }
  });

  /**
 * Basis scans replay up to 30 transactions over the RPC, so results are held for 10 minutes.
 * The cache is per-instance memory; a restart simply rescans.
 */
const basisCache = new Map<string, { at: number; result: OnchainBasisResult }>();
const BASIS_TTL_MS = 10 * 60_000;

app.get('/api/wallet/:address/basis/:mint', async (req, res, next) => {
 const wallet = String(req.params.address ?? '').trim();
 const mint = String(req.params.mint ?? '').trim();
 if (!isLikelyAddress(wallet) || !isLikelyAddress(mint)) {
 res.status(400).json({ kind: 'invalid', error: 'Wallet and mint must both be Solana addresses.' });
 return;
 }

 const key = `${wallet}:${mint}`;
 const cached = basisCache.get(key);
 if (cached && Date.now() - cached.at < BASIS_TTL_MS) {
 res.json(cached.result);
 return;
 }

 try {
 const limitRaw = Number(req.query.limit);
 const limit = Number.isFinite(limitRaw) && limitRaw > 0 ? limitRaw : undefined;
 const result = await getOnchainBasis(wallet, mint, limit);
 basisCache.set(key, { at: Date.now(), result });
 res.json(result);
 } catch (error) {
 next(error);
 }
});

app.use('/api', (_req, res) => {
    res.status(404).json({ kind: 'not_found', error: 'Unknown API route.' });
  });

  if (existsSync(distDir)) {
    app.use(express.static(distDir, { index: false, maxAge: '1h' }));
    app.use((req, res, next) => {
      if (req.method !== 'GET') return next();
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (error instanceof ConfigError) {
      res.status(503).json({ kind: 'config', error: error.message });
      return;
    }
    if (error instanceof DataUnavailableError) {
      res.status(503).json({
        kind: 'unavailable',
        source: error.source,
        error: error.message,
        detail: error.detail ?? null,
      });
      return;
    }
    // eslint-disable-next-line no-console
    console.error('[api] unhandled error:', errorMessage(error));
    res.status(500).json({ kind: 'error', error: 'Internal error while assembling the snapshot.' });
  });

  return app;
}
