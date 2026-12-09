/** E2E: runs getOnchainBasis for the LDR mint against the live RPC and prints the result. */
import { getOnchainBasis } from '../data/onchainBasis.js';

const WALLET = '8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2';
const LDR = '63SEEeLpY9NTSE1cKQQhZZpE8esBjHnXwFdJR5A6M7pun';

const t0 = Date.now();
const result = await getOnchainBasis(WALLET, LDR);
console.log(`elapsed: ${Date.now() - t0}ms`);
console.log(JSON.stringify(result, null, 2));
