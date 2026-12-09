import { getWalletPortfolio } from '../data/wallet.js';
import { env, hasCoinGeckoKey } from '../data/env.js';
import { errorMessage } from '../data/errors.js';

const addr = process.argv[2];
if (!addr) { console.error('usage'); process.exit(1); }

const t0 = Date.now();
console.log('start', new Date().toISOString());
try {
 const result = await getWalletPortfolio(addr, { limitPct: 0.1 });
 console.log('elapsed ms', Date.now() - t0);
 console.log('holdings', result.portfolio.holdingsCount);
 console.log('totalValueUsd', result.portfolio.totalValueUsd);
 console.log('problems', result.portfolio.problems);
} catch (e) {
 console.log('elapsed ms', Date.now() - t0);
 console.error('FAILED', errorMessage(e));
}
