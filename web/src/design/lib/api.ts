import type {
  ExitLimitPct,
  PresetToken,
  TokenAnalysisResponse,
  WalletDashboardResponse,
} from '../types/ui';

async function fetchJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data?.error || `Request failed (${res.status})`);
  }
  return data as T;
}

export async function fetchHealth(): Promise<{
  ok: boolean;
  mode: 'live' | 'demo';
  coingeckoConfigured: boolean;
  solanaRpcConfigured: boolean;
}> {
  return fetchJson('/api/health');
}

export async function fetchPresetTokens(): Promise<{
  mode: 'live' | 'demo';
  presets: PresetToken[];
}> {
  return fetchJson('/api/tokens/presets');
}

export async function fetchTokenAnalysis(
  mint: string,
  sizeUsd: number,
  limitPct: ExitLimitPct,
): Promise<TokenAnalysisResponse> {
  const qs = new URLSearchParams({
    sizeUsd: String(sizeUsd),
    limitPct: String(limitPct),
  });
  return fetchJson(`/api/token/${encodeURIComponent(mint)}?${qs.toString()}`);
}

export async function fetchWalletDashboard(
  address: string,
  limitPct: ExitLimitPct,
): Promise<WalletDashboardResponse> {
  const qs = new URLSearchParams({ limitPct: String(limitPct) });
  return fetchJson(`/api/wallet/${encodeURIComponent(address)}?${qs.toString()}`);
}

export async function buildSwapTransaction(
  quoteResponse: unknown,
  userPublicKey: string,
): Promise<{ swapTransaction: string }> {
  return fetchJson('/api/swap-tx', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ quoteResponse, userPublicKey }),
  });
}
