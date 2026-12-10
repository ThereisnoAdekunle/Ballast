import { useEffect, useRef, useState } from 'react';
import type { Health } from './lib/api';
import { getHealth } from './lib/api';
import {
  connectWallet,
  listWallets,
  onWalletsChanged,
  type ConnectedWallet,
  type WalletOption,
} from './lib/wallet';
import { Navbar, type AppRoute } from './design/components/Navbar';
import { CheckPage } from './design/pages/CheckPage';
import { WalletPage } from './design/pages/WalletPage';
import { HowItWorksPage } from './design/pages/HowItWorksPage';
import { DesignGallery } from './design/pages/DesignGallery';
import { AmbientMesh } from './design/components/AmbientMesh';
import { Preloader } from './design/components/Preloader';
import { IntroGate } from './design/components/IntroGate';

function routeFromHash(hash: string): AppRoute {
  if (hash.startsWith('#/wallet')) return '/wallet';
  if (hash.startsWith('#/how')) return '/how-it-works';
  if (hash.startsWith('#/design')) return '/design';
  return '/';
}

function hashForRoute(route: AppRoute): string {
  switch (route) {
    case '/wallet':
      return '#/wallet';
    case '/how-it-works':
      return '#/how';
    case '/design':
      return '#/design';
    default:
      return '#/check';
  }
}

function initialTheme(): 'dark' | 'light' {
  try {
    const stored = window.localStorage.getItem('ballast-theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage can be blocked; the default theme still applies.
  }
  return 'dark';
}

function short(address: string): string {
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** Design-styled wallet control + theme toggle for the navbar's right slot. */
function WalletControl({
  wallet,
  onWallet,
  openSignal,
  theme,
  onToggleTheme,
}: {
  wallet: ConnectedWallet | null;
  onWallet: (wallet: ConnectedWallet | null) => void;
  openSignal: number;
  theme: 'dark' | 'light';
  onToggleTheme: () => void;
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

  return (
    <div className="flex items-center gap-2">
      {wallet ? (
        <div className="inline-flex items-center gap-2 border border-border-strong bg-surface-elevated rounded-lg px-3 py-1.5">
          <span className="text-xs font-mono-num text-text" title={`${wallet.name} · ${wallet.address}`}>
            {short(wallet.address)}
          </span>
          <button
            type="button"
            onClick={() => void disconnect()}
            className="text-xs text-muted hover:text-text pl-1.5 border-l border-border interactive-transition"
          >
            Exit
          </button>
        </div>
      ) : (
        <div className="relative" ref={rootRef}>
          <button
            type="button"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-haspopup="menu"
            className="h-9 px-3 rounded-lg border border-accent-border bg-accent-tint text-xs font-medium text-accent interactive-transition"
          >
            Connect wallet
          </button>
          {open && (
            <div
              role="menu"
              aria-label="Wallets"
              className="absolute right-0 z-20 mt-2 w-60 rounded-lg border border-border bg-surface-elevated p-1 shadow-lg"
            >
              {options.length === 0 && (
                <p className="px-2 py-2 text-xs text-muted">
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
                  className="flex min-h-10 w-full items-center gap-2 rounded-md px-2 text-left text-sm text-text hover:bg-surface-hover disabled:opacity-50 interactive-transition"
                >
                  {option.icon ? (
                    <img src={option.icon} alt="" width={20} height={20} className="rounded" />
                  ) : null}
                  {option.name}
                </button>
              ))}
              {busy && <p className="px-2 py-1 text-xs text-muted">Waiting for the wallet…</p>}
              {error && <p className="px-2 py-1 text-xs text-block">{error}</p>}
            </div>
          )}
        </div>
      )}

      <button
        type="button"
        onClick={onToggleTheme}
        aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
        className="h-9 w-9 inline-flex items-center justify-center rounded-lg border border-border text-xs text-muted hover:text-text hover:border-border-strong interactive-transition"
      >
        {theme === 'dark' ? 'Light' : 'Dark'}
      </button>
    </div>
  );
}

export default function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [route, setRoute] = useState<AppRoute>(() => routeFromHash(window.location.hash));
  const [theme, setTheme] = useState<'dark' | 'light'>(initialTheme);
  const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
  const [connectSignal, setConnectSignal] = useState(0);
const [bootStage, setBootStage] = useState<'gate' | 'in' | 'leaving' | 'done'>('gate');

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then((h) => { setHealth(h); })
      .catch((cause: unknown) => {
        if (controller.signal.aborted) return;
        setHealthError(cause instanceof Error ? cause.message : String(cause));
      });
    return () => controller.abort();
  }, []);

  useEffect(() => {
    function onHashChange() {
      setRoute(routeFromHash(window.location.hash));
      window.scrollTo({ top: 0 });
    }
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      window.localStorage.setItem('ballast-theme', theme);
    } catch {
      // Storage can be blocked; the theme still applies for this page view.
    }
  }, [theme]);

  useEffect(() => {
if (bootStage !== 'in') return;
const maxHint = window.setTimeout(() => setBootStage('leaving'), 3000);
return () => window.clearTimeout(maxHint);
}, [bootStage]);

useEffect(() => {
if (bootStage !== 'leaving') return;
const t = window.setTimeout(() => setBootStage('done'), 220);
return () => window.clearTimeout(t);
}, [bootStage]);

function navigate(next: AppRoute) {
    window.location.hash = hashForRoute(next);
    setRoute(next);
    window.scrollTo({ top: 0 });
  }

  function openWallet() {
    setConnectSignal((value) => value + 1);
  }

  function checkHolding(mint: string, sizeUsd: number) {
    window.location.hash = `#/check?mint=${encodeURIComponent(mint)}&size=${Math.round(sizeUsd)}`;
    setRoute('/');
    window.scrollTo({ top: 0 });
  }

  return (
    <div className="min-h-dvh text-text">
{bootStage === 'gate' && <IntroGate onDone={() => setBootStage('in')} />}
{bootStage === 'in' || bootStage === 'leaving' ? <Preloader leaving={bootStage === 'leaving'} /> : null}
<AmbientMesh />
      <Navbar
        route={route}
        onNavigate={navigate}
        isDemoMode={health?.mode === 'demo'}
        rightSlot={
          <WalletControl
            wallet={wallet}
            onWallet={setWallet}
            openSignal={connectSignal}
            theme={theme}
            onToggleTheme={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
          />
        }
      />

      {healthError && (
        <div className="border-b border-border bg-surface">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-3 text-sm text-block">
            <strong>The API is not answering.</strong> {healthError} Start it with{' '}
            <code className="mono">npm run dev</code>.
          </div>
        </div>
      )}

      {health?.mode === 'demo' && health.demoNote && (
        <div className="border-b border-border bg-surface">
          <div className="mx-auto max-w-[1240px] px-4 sm:px-6 py-3 text-sm text-muted">
            <strong className="text-text">Demo data.</strong> {health.demoNote}
          </div>
        </div>
      )}

      {route === '/' && <CheckPage health={health} wallet={wallet} onRequestConnect={openWallet} />}
      {route === '/wallet' && (
        <WalletPage wallet={wallet} onConnect={openWallet} onCheckHolding={checkHolding} />
      )}
      {route === '/how-it-works' && <HowItWorksPage />}
      {route === '/design' && <DesignGallery />}

      <footer className="mx-auto mt-8 max-w-[1240px] px-4 pb-8 text-xs text-muted sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-border pt-4">
          <span>
            Data: CoinGecko onchain · Solana RPC · Jupiter. Every figure is labelled with its source and
            timestamp. Missing data is shown as Unavailable, never as zero.
          </span>
          <button type="button" onClick={() => navigate('/design')} className="underline underline-offset-2">
            Design system
          </button>
        </div>
      </footer>
    </div>
  );
}