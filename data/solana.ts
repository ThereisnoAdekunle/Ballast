import type { SourceName } from '../core/types.js';
import { env } from './env.js';
import { DataUnavailableError } from './errors.js';
import { fetchJson } from './http.js';

const SOURCE: SourceName = 'Solana RPC';

export const TOKEN_PROGRAM_ID = 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA';
export const TOKEN_2022_PROGRAM_ID = 'TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb';
export const LAMPORTS_PER_SOL = 1_000_000_000;
export const SOL_MINT = 'So11111111111111111111111111111111111111112';

export interface MintInfo {
  mintAuthority: string | null;
  freezeAuthority: string | null;
  /** Raw base-unit supply as a decimal string. */
  supply: string;
  decimals: number;
}

export interface LargestAccount {
  address: string;
  /** UI amount, decimals applied. Null when the RPC omits it. */
  uiAmount: number | null;
}

export interface WalletTokenAccount {
  mint: string;
  amountBase: string;
  decimals: number;
  uiAmount: number;
  tokenProgram: string;
}

interface JsonRpcEnvelope<T> {
  jsonrpc: '2.0';
  id: number;
  result?: T;
  error?: { code: number; message: string; data?: unknown };
}

const BASE58 = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;

export function isLikelyAddress(value: string): boolean {
  return BASE58.test(value.trim());
}

async function rpc<T>(
  method: string,
  params: unknown[],
  cacheKey: string,
  cacheTtlMs: number,
): Promise<T> {
  const body = await fetchJson<JsonRpcEnvelope<T>>(env.solanaRpcUrl, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
    cacheKey,
    cacheTtlMs,
  });

  if (body.error) {
    throw new DataUnavailableError(
      SOURCE,
      `Solana RPC error: ${body.error.message}`,
      `JSON-RPC code ${body.error.code} from ${new URL(env.solanaRpcUrl).host}`,
    );
  }
  if (body.result === undefined) {
    throw new DataUnavailableError(SOURCE, 'Solana RPC returned no result');
  }
  return body.result;
}

export async function getMintInfo(mint: string): Promise<MintInfo> {
  const result = await rpc<{
    value: { data?: { parsed?: { info?: Record<string, unknown> } } } | null;
  }>('getAccountInfo', [mint, { encoding: 'jsonParsed', commitment: 'confirmed' }], `sol:mint:${mint}`, 60_000);

  const info = result.value?.data?.parsed?.info;
  if (!info || typeof info.supply !== 'string' || typeof info.decimals !== 'number') {
    throw new DataUnavailableError(
      SOURCE,
      'Mint account could not be parsed',
      'The address may not be an SPL mint, or the RPC node returned an unexpected shape.',
    );
  }

  return {
    mintAuthority: typeof info.mintAuthority === 'string' ? info.mintAuthority : null,
    freezeAuthority: typeof info.freezeAuthority === 'string' ? info.freezeAuthority : null,
    supply: info.supply,
    decimals: info.decimals,
  };
}

/** Top 20 token accounts. These may include pool vaults; normalize.ts says so in the note. */
export async function getLargestTokenAccounts(mint: string): Promise<LargestAccount[]> {
  const result = await rpc<{
    value: Array<{
      address: string;
      amount: string;
      decimals: number;
      uiAmount: number | null;
      uiAmountString?: string;
    }>;
  }>(
    'getTokenLargestAccounts',
    [mint, { commitment: 'confirmed' }],
    `sol:largest:${mint}`,
    60_000,
  );

  if (!Array.isArray(result.value)) {
    throw new DataUnavailableError(SOURCE, 'Unexpected top-holder response');
  }

  return result.value.map((account) => ({
    address: account.address,
    uiAmount:
      typeof account.uiAmount === 'number'
        ? account.uiAmount
        : account.uiAmountString
          ? Number(account.uiAmountString)
          : null,
  }));
}

interface ParsedTokenAccount {
  account: {
    data: {
      parsed?: {
        info?: {
          mint?: string;
          tokenAmount?: { amount?: string; decimals?: number; uiAmount?: number | null; uiAmountString?: string };
        };
      };
    };
  };
}

function parseTokenAccounts(
  value: ParsedTokenAccount[] | undefined,
  tokenProgram: string,
  into: Map<string, WalletTokenAccount>,
): void {
  if (!Array.isArray(value)) return;
  for (const entry of value) {
    const info = entry.account.data.parsed?.info;
    const mint = info?.mint;
    const tokenAmount = info?.tokenAmount;
    if (!mint || !tokenAmount || typeof tokenAmount.decimals !== 'number') continue;

    const uiAmount =
      typeof tokenAmount.uiAmount === 'number'
        ? tokenAmount.uiAmount
        : tokenAmount.uiAmountString
          ? Number(tokenAmount.uiAmountString)
          : 0;
    if (!Number.isFinite(uiAmount) || uiAmount <= 0) continue;

    const existing = into.get(mint);
    if (existing) {
      existing.uiAmount += uiAmount;
      existing.amountBase = String(BigInt(existing.amountBase) + BigInt(tokenAmount.amount ?? '0'));
    } else {
      into.set(mint, {
        mint,
        amountBase: tokenAmount.amount ?? '0',
        decimals: tokenAmount.decimals,
        uiAmount,
        tokenProgram,
      });
    }
  }
}

/** All non-zero SPL balances for a wallet, across both token programs. */
export async function getWalletTokenAccounts(owner: string): Promise<WalletTokenAccount[]> {
  const lookup = (programId: string) =>
    rpc<{ value: ParsedTokenAccount[] }>(
      'getTokenAccountsByOwner',
      [owner, { programId }, { encoding: 'jsonParsed', commitment: 'confirmed' }],
      `sol:wallet:${owner}:${programId}`,
      30_000,
    );

  const [legacy, token2022] = await Promise.allSettled([
    lookup(TOKEN_PROGRAM_ID),
    lookup(TOKEN_2022_PROGRAM_ID),
  ]);

  if (legacy.status === 'rejected' && token2022.status === 'rejected') {
    throw legacy.reason instanceof Error
      ? legacy.reason
      : new DataUnavailableError(SOURCE, 'Wallet token accounts unavailable');
  }

  const accounts = new Map<string, WalletTokenAccount>();
  if (legacy.status === 'fulfilled') parseTokenAccounts(legacy.value.value, TOKEN_PROGRAM_ID, accounts);
  if (token2022.status === 'fulfilled') parseTokenAccounts(token2022.value.value, TOKEN_2022_PROGRAM_ID, accounts);

  return [...accounts.values()];
}

export async function getSolBalance(owner: string): Promise<number> {
 const result = await rpc<{ value: number }>('getBalance', [owner, { commitment: 'confirmed' }], `sol:balance:${owner}`, 30_000);
 return (result.value ?? 0) / LAMPORTS_PER_SOL;
}
