import 'dotenv/config';

export type CoinGeckoPlan = 'pro' | 'demo';

const plan = process.env.COINGECKO_PLAN?.trim().toLowerCase();

export const env = {
  coingeckoApiKey: process.env.COINGECKO_API_KEY?.trim() ?? '',
  coingeckoPlan: (plan === 'demo' ? 'demo' : 'pro') as CoinGeckoPlan,
  jupiterApiKey: process.env.JUPITER_API_KEY?.trim() ?? '',
  solanaRpcUrl:
    process.env.SOLANA_RPC_URL?.trim() || 'https://api.mainnet-beta.solana.com',
  port: Number.parseInt(process.env.PORT ?? '8787', 10),
} as const;

export const hasCoinGeckoKey = (): boolean => env.coingeckoApiKey.length > 0;

/**
 * Demo mode serves recorded samples from data/samples/ and is labelled as such everywhere.
 * It turns on when no key exists (so a judge can run the app immediately) and can be forced
 * on or off with TAILGUARD_DEMO=1 / 0.
 */
export function demoMode(): boolean {
  const setting = process.env.TAILGUARD_DEMO?.trim().toLowerCase();
  if (setting === '0' || setting === 'false') return false;
  if (setting === '1' || setting === 'true') return true;
  return !hasCoinGeckoKey();
}
