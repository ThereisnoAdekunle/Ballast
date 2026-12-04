import { useEffect, useRef, useState } from 'react';
import { connectWallet, listWallets, onWalletsChanged, type ConnectedWallet, type WalletOption } from '../lib/wallet';

function short(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/**
 * Wallet Standard discovery and connection. The private key never leaves the wallet extension:
 * this only asks it to connect and, later, to sign one transaction.
 */
export function WalletMenu({
  wallet,
  onWallet,
  openSignal = 0,
}: {
  wallet: ConnectedWallet | null;
  onWallet: (wallet: ConnectedWallet | null) => void;
  /** Bumping this opens the wallet list, so other panels can send the user here. */
  openSignal?: number;
}) {
  const [options, setOptions] = useState<WalletOption[]>(() => listWallets());
  const [open, setOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const rootRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (openSignal > 0) setOpen(true);
  }, [openSignal]);

  useEffect(() => {
    const refresh = () => setOptions(listWallets());
    refresh();
    return onWalletsChanged(refresh);
  }, []);

  useEffect(() => {
    if (!open) return;
    function onPointer(event: MouseEvent) {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false);
    }
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false);
    }
    document.addEventListener('mousedown', onPointer);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onPointer);
      document.removeEventListener('keydown', onKey);
    };
  }, [open]);

  async function connect(id: string) {
    setBusy(true);
    setError(null);
    try {
      const connected = await connectWallet(id);
      onWallet(connected);
      setOpen(false);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : String(cause));
    } finally {
      setBusy(false);
    }
  }

  async function disconnect() {
    const current = wallet;
    onWallet(null);
    setOpen(false);
    try {
      await current?.disconnect();
    } catch {
      // A wallet that refuses to disconnect still drops out of this page.
    }
  }

  if (wallet) {
    return (
      <div className="flex items-center gap-1">
        <span
          className="mono hidden rounded-[var(--radius-s)] border border-[var(--line)] px-2 py-1.5 text-xs text-[var(--muted)] sm:inline"
          title={`${wallet.name} · ${wallet.address}`}
        >
          {short(wallet.address)}
        </span>
        <button
          type="button"
          onClick={disconnect}
          className="min-h-11 rounded-[var(--radius-s)] border border-[var(--line)] px-3 text-sm"
        >
          Disconnect
        </button>
      </div>
    );
  }

  return (
    <div className="relative" ref={rootRef}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
        className="min-h-11 rounded-[var(--radius-s)] border border-[var(--accent)] px-3 text-sm font-medium text-[var(--accent)]"
      >
        Connect wallet
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Wallets"
          className="absolute right-0 z-20 mt-2 w-64 rounded-[var(--radius-s)] border border-[var(--line)] bg-[var(--surface)] p-1 shadow-lg"
        >
          {options.length === 0 && (
            <p className="px-2 py-2 text-xs text-[var(--muted)]">
              No Solana wallet found. Install a Wallet Standard wallet such as Phantom or Solflare,
              then reopen this menu.
            </p>
          )}
          {options.map((option) => (
            <button
              key={option.id}
              type="button"
              role="menuitem"
              disabled={busy}
              onClick={() => void connect(option.id)}
              className="flex min-h-11 w-full items-center gap-2 rounded-[var(--radius-s)] px-2 text-left text-sm hover:bg-[var(--raised)] disabled:opacity-50"
            >
              {option.icon ? (
                <img src={option.icon} alt="" width={20} height={20} className="rounded" />
              ) : null}
              {option.name}
            </button>
          ))}
          {busy && <p className="px-2 py-1 text-xs text-[var(--muted)]">Waiting for the wallet…</p>}
          {error && <p className="px-2 py-1 text-xs text-[var(--block)]">{error}</p>}
        </div>
      )}
    </div>
  );
}