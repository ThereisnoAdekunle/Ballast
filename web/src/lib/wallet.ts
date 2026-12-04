import { getWallets } from '@wallet-standard/app';

/**
 * Wallet connection over the Wallet Standard, so no wallet-specific SDK is bundled and the
 * private key never leaves the wallet's own extension. Only two features are used: connect,
 * and `solana:signTransaction`, which takes serialized bytes and returns signed bytes. Tailguard
 * signs nothing itself and cannot access the key.
 */

const MAINNET = 'solana:mainnet';

interface WalletAccount {
address: string;
publicKey: Uint8Array;
chains: readonly string[];
features: readonly string[];
}

interface StandardWallet {
name: string;
icon: string;
chains: readonly string[];
accounts: readonly WalletAccount[];
features: Record<string, unknown>;
}

interface ConnectFeature {
connect(input?: { silent?: boolean }): Promise<{ accounts: readonly WalletAccount[] }>;
}

interface DisconnectFeature {
disconnect(): Promise<void>;
}

interface SignTransactionFeature {
signTransaction(
...inputs: readonly {
account: WalletAccount;
chain?: string;
transaction: Uint8Array;
}[]
): Promise<readonly { signedTransaction: Uint8Array }[]>;
}

export interface WalletOption {
id: string;
name: string;
icon: string;
}

export interface ConnectedWallet {
name: string;
address: string;
signTransaction(transaction: Uint8Array): Promise<Uint8Array>;
disconnect(): Promise<void>;
}

function feature<T>(wallet: StandardWallet, key: string, check: (value: Record<string, unknown>) => boolean): T | null {
const value = wallet.features[key];
if (typeof value !== 'object' || value === null) return null;
return check(value as Record<string, unknown>) ? (value as T) : null;
}

function standard(): readonly StandardWallet[] {
return getWallets().get() as unknown as readonly StandardWallet[];
}

function supportsSolana(wallet: StandardWallet): boolean {
const chains = wallet.accounts.flatMap((account) => account.chains);
return (chains.length > 0 ? chains : wallet.chains).includes(MAINNET);
}

function usable(wallet: StandardWallet): boolean {
if (!supportsSolana(wallet)) return false;
return (
feature<ConnectFeature>(wallet, 'standard:connect', (value) => typeof value.connect === 'function') !== null &&
feature<SignTransactionFeature>(wallet, 'solana:signTransaction', (value) => typeof value.signTransaction === 'function') !== null
);
}

function key(wallet: StandardWallet): string {
return `${wallet.name}:${wallet.icon.slice(0, 48)}`;
}

export function listWallets(): WalletOption[] {
return standard()
.filter(usable)
.map((wallet) => ({ id: key(wallet), name: wallet.name, icon: wallet.icon }));
}

/** Calls back when a wallet appears or goes away (extensions inject after the page loads). */
export function onWalletsChanged(callback: () => void): () => void {
const registry = getWallets();
const offRegister = registry.on('register', callback);
const offUnregister = registry.on('unregister', callback);
return () => {
offRegister();
offUnregister();
};
}

export async function connectWallet(id: string): Promise<ConnectedWallet> {
const wallet = standard().find((candidate) => key(candidate) === id);
if (!wallet) throw new Error('That wallet is no longer available.');

const connect = feature<ConnectFeature>(wallet, 'standard:connect', (value) => typeof value.connect === 'function');
if (!connect) throw new Error(`${wallet.name} does not support connecting.`);

const { accounts } = await connect.connect();
const account = accounts.find((entry) => entry.chains.includes(MAINNET)) ?? accounts[0];
if (!account) throw new Error(`${wallet.name} returned no accounts.`);

const signer = feature<SignTransactionFeature>(
wallet,
'solana:signTransaction',
(value) => typeof value.signTransaction === 'function',
);
if (!signer) throw new Error(`${wallet.name} cannot sign Solana transactions.`);

const disconnectFeature = feature<DisconnectFeature>(
wallet,
'standard:disconnect',
(value) => typeof value.disconnect === 'function',
);

return {
name: wallet.name,
address: account.address,
async signTransaction(transaction: Uint8Array): Promise<Uint8Array> {
const [result] = await signer.signTransaction({ account, chain: MAINNET, transaction });
if (!result?.signedTransaction) throw new Error('The wallet returned no signed transaction.');
return result.signedTransaction;
},
async disconnect(): Promise<void> {
if (disconnectFeature) await disconnectFeature.disconnect();
},
};
}

export function bytesToBase64(bytes: Uint8Array): string {
let binary = '';
const chunk = 0x8000;
for (let index = 0; index < bytes.length; index += chunk) {
binary += String.fromCharCode(...bytes.subarray(index, index + chunk));
}
return btoa(binary);
}

export function base64ToBytes(value: string): Uint8Array {
const binary = atob(value);
const bytes = new Uint8Array(binary.length);
for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
return bytes;
}