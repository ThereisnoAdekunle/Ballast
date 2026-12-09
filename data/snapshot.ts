import type { TokenSnapshot } from '../core/types.js';
import { getOnchainToken } from './coingecko.js';
import { ConfigError, DataUnavailableError } from './errors.js';
import { buildSnapshot } from './normalize.js';
import { getLargestTokenAccounts, getMintInfo, isLikelyAddress, type LargestAccount, type MintInfo } from './solana.js';

export const SOLANA_NETWORK = 'solana';

/**
 * Assemble a token snapshot from CoinGecko (identity, price, pools) and Solana RPC (mint
 * authority, freeze authority, supply, largest accounts). CoinGecko is required; the RPC
 * lookups degrade to null and the snapshot's `problems` says what is missing.
 */
export async function getTokenSnapshot(mint: string): Promise<TokenSnapshot> {
  if (!isLikelyAddress(mint)) {
    throw new DataUnavailableError('Solana RPC', 'That does not look like a Solana address.');
  }

  const [cgResult, mintResult, largestResult] = await Promise.allSettled([
    getOnchainToken(SOLANA_NETWORK, mint),
    getMintInfo(mint),
    getLargestTokenAccounts(mint),
  ]);

  if (cgResult.status === 'rejected') {
    throw cgResult.reason instanceof ConfigError || cgResult.reason instanceof DataUnavailableError
      ? cgResult.reason
      : new DataUnavailableError(
          'CoinGecko',
          'CoinGecko token lookup failed',
          cgResult.reason instanceof Error ? cgResult.reason.message : String(cgResult.reason),
        );
  }

  const cgFetchedAt = new Date().toISOString();
  const rpcFetchedAt = new Date().toISOString();

  const mintInfo: MintInfo | null =
    mintResult.status === 'fulfilled' ? mintResult.value : null;
  const largest: LargestAccount[] | null =
    largestResult.status === 'fulfilled' ? largestResult.value : null;

  return buildSnapshot({
    mint,
    network: SOLANA_NETWORK,
    cg: cgResult.value,
    mintInfo,
    largest,
    cgFetchedAt,
    rpcFetchedAt,
  });
}
