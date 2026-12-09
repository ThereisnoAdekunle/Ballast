import { describe, expect, it } from 'vitest';
import { applyFlow, averageCostBasisUsd, deriveAssociatedTokenAddress, nativeSolDeltaLamports, type LedgerState } from './onchainBasis.js';

function freshState(): LedgerState {
return { positionBase: 0n, spentUsd: 0, receivedUsd: 0, acquiredUnits: 0n, oldestBlockTime: null };
}

describe('average-cost ledger', () => {
it('tracks a buy at its paid price', () => {
const state = freshState();
applyFlow(state, 1000n, 50, 0, 100);
expect(state.positionBase).toBe(1000n);
expect(state.spentUsd).toBe(50);
expect(averageCostBasisUsd(state)).toBeCloseTo(50, 6);
});

it('dilutes the average when tokens arrive without a spend (airdrop)', () => {
const state = freshState();
applyFlow(state, 1000n, 50, 0, 100);
applyFlow(state, 1000n, 0, 0, 100);
expect(averageCostBasisUsd(state)).toBeCloseTo(50, 6);
expect(state.spentUsd).toBe(50);
});

it('reduces the remaining basis on a sell at realized proceeds', () => {
const state = freshState();
applyFlow(state, 1000n, 50, 0, 100);
applyFlow(state, -400n, 0, 30, 200);
expect(state.positionBase).toBe(600n);
expect(state.acquiredUnits).toBe(1000n);
expect(state.receivedUsd).toBe(30);
expect(averageCostBasisUsd(state)).toBeCloseTo(30, 6);
});

it('never reports a basis when nothing was ever paid for', () => {
const state = freshState();
applyFlow(state, 500n, 0, 0, 100);
expect(averageCostBasisUsd(state)).toBeNull();
});

it('clamps the position at zero rather than going negative', () => {
const state = freshState();
applyFlow(state, 100n, 5, 0, 100);
applyFlow(state, -300n, 0, 9, 200);
expect(state.positionBase).toBe(0n);
});

it('ignores zero-delta transactions', () => {
const state = freshState();
applyFlow(state, 0n, 0, 0, 100);
expect(state.positionBase).toBe(0n);
expect(state.oldestBlockTime).toBe(100);
});
});

describe('nativeSolDeltaLamports', () => {
const tx = (accountKeys: string[], pre: number[], post: number[], fee?: number) => ({
meta: { err: null, preBalances: pre, postBalances: post, fee },
transaction: { message: { accountKeys } },
});

it('sums lamport deltas across every account of the wallet', () => {
const delta = nativeSolDeltaLamports(tx(['W', 'P', 'W'], [0, 5, 1_000_000], [2_000_000, 5, 900_000]), 'W');
expect(delta).toBe(1_900_000);
});

it('adds the fee back so it is not mistaken for trade flow', () => {
const delta = nativeSolDeltaLamports(tx(['W'], [1_000_000], [995_000], 5_000), 'W');
expect(delta).toBe(0);
});

it('reads versioned-transaction object accountKeys and loaded writable addresses', () => {
const versioned = {
meta: {
err: null,
preBalances: [0, 1_000_000],
postBalances: [0, 400_000],
fee: 5_000,
loadedAddresses: { writable: ['W'] },
},
transaction: { message: { accountKeys: [{ pubkey: 'P', signer: true, writable: true }] } },
};
expect(nativeSolDeltaLamports(versioned as never, 'W')).toBe(-595_000);
});

it('returns zero when balances or keys are missing', () => {
expect(nativeSolDeltaLamports({ meta: { err: null } }, 'W')).toBe(0);
});
});

describe('deriveAssociatedTokenAddress', () => {
it('derives a stable valid base58 ATA for the legacy token program', () => {
const a = deriveAssociatedTokenAddress('8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
const b = deriveAssociatedTokenAddress('8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA');
expect(a).toBeTruthy();
expect(a).toBe(b);
expect(a).toMatch(/^[1-9A-HJ-NP-Za-km-z]{32,44}$/);
});
it('returns null for invalid input instead of throwing', () => {
expect(deriveAssociatedTokenAddress('not-an-address', 'DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263', 'TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA')).toBeNull();
});
});
