/** End-to-end: runs getOnchainBasis against the live RPC and prints the result. */
import { getOnchainBasis } from '../data/onchainBasis.js';

const WALLET = '8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2';
const BONK = 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263';

const t0 = Date.now();
const result = await getOnchainBasis(WALLET, BONK);
console.log(`elapsed: ${Date.now() - t0}ms`);
console.log(JSON.stringify(result, null, 2));