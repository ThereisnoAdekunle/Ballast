import { useEffect, useState } from 'react';
import type { Health } from './lib/api';
import { getHealth } from './lib/api';
import { readSettings, writeSettings, type Settings } from './lib/settings';
import type { ConnectedWallet } from './lib/wallet';
import { WalletMenu } from './components/WalletMenu';
import { Alerts } from './screens/Alerts';
import { Check } from './screens/Check';
import { Design } from './screens/Design';
import { HowItWorks } from './screens/HowItWorks';
import { Landing } from './screens/Landing';
import { Portfolio } from './screens/Portfolio';
import { Services } from './screens/Services';
import { Wallet } from './screens/Wallet';
import { useLenis } from './hooks/useLenis';

type Route = 'landing' | 'check' | 'wallet' | 'portfolio' | 'how' | 'design' | 'services' | 'alerts';

const NAV: { route: Route; label: string; hash: string }[] = [
  { route: 'check', label: 'Check', hash: '#/check' },
  { route: 'wallet', label: 'My Wallet', hash: '#/wallet' },
 { route: 'portfolio', label: 'Portfolio', hash: '#/portfolio' },
  { route: 'how', label: 'How it works', hash: '#/how' },
  { route: 'services', label: 'Services', hash: '#/services' },
{ route: 'alerts', label: 'Alerts', hash: '#/alerts' },
];

function routeFromHash(hash: string): Route {
  if (hash === '' || hash === '#' || hash === '#/' || hash.startsWith('#/landing')) return 'landing';
  if (hash.startsWith('#/wallet')) return 'wallet';
if (hash.startsWith('#/portfolio')) return 'portfolio';
  if (hash.startsWith('#/how')) return 'how';
  if (hash.startsWith('#/design')) return 'design';
  if (hash.startsWith('#/services')) return 'services';
if (hash.startsWith('#/alerts')) return 'alerts';
  return 'check';
}

function initialTheme(): 'dark' | 'light' {
  try {
    const stored = window.localStorage.getItem('tailguard-theme');
    if (stored === 'light' || stored === 'dark') return stored;
  } catch {
    // Storage can be blocked; the default theme still applies.
  }
  return 'dark';
}

export default function App() {
  useLenis();
 const [health, setHealth] = useState<Health | null>(null);
  const [healthError, setHealthError] = useState<string | null>(null);
  const [route, setRoute] = useState<Route>(() => routeFromHash(window.location.hash));
  const [theme, setTheme] = useState<'dark' | 'light'>(initialTheme);
const [settings, setSettings] = useState<Settings>(readSettings);
const [wallet, setWallet] = useState<ConnectedWallet | null>(null);
const [connectSignal, setConnectSignal] = useState(0);
const [scrolled, setScrolled] = useState(false);
const [readProgress, setReadProgress] = useState(0);

  useEffect(() => {
    const controller = new AbortController();
    getHealth(controller.signal)
      .then(setHealth)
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
      window.localStorage.setItem('tailguard-theme', theme);
    } catch {
      // Storage can be blocked; the theme still applies for this page view.
    }
  }, [theme]);

useEffect(() => {
writeSettings(settings);
}, [settings]);

useEffect(() => {
function onScroll() {
const y = window.scrollY;
setScrolled(y > 12);
const doc = document.documentElement;
const max = doc.scrollHeight - doc.clientHeight;
setReadProgress(max > 0 ? Math.min(1, y / max) : 0);
}
onScroll();
window.addEventListener('scroll', onScroll, { passive: true });
return () => window.removeEventListener('scroll', onScroll);
}, []);

  return (
    <div className="min-h-dvh">
      <div
aria-hidden="true"
className="fixed left-0 top-0 z-50 h-[3px] bg-[var(--accent)] transition-[width] duration-150"
style={{ width: `${readProgress * 100}%` }}
/>
<header
className={`sticky top-0 z-40 border-b border-[var(--line)] bg-[var(--bg)] transition-all ${
scrolled ? 'py-1.5 shadow-sm' : 'py-0'
}`}
>
        <div className={`mx-auto flex max-w-[1180px] flex-wrap items-center gap-3 px-4 sm:px-6 ${scrolled ? 'py-2' : 'py-3'}`}>
          <a href="#/" className="flex items-center gap-2.5 rounded-[var(--radius-s)]">
            <svg width="26" height="26" viewBox="0 0 28 28" aria-hidden="true">
              <path
                d="M14 2 24 6v8c0 6-4.2 10.2-10 12C8.2 24.2 4 20 4 14V6z"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="2"
              />
              <path
                d="M9 10c2 0 3 3 5 5s3 2 5 1"
                fill="none"
                stroke="var(--accent)"
                strokeWidth="1.5"
                strokeLinecap="round"
              />
            </svg>
            <span className="text-base font-medium tracking-tight">Tailguard</span>
            <span className="hidden text-xs text-[var(--muted)] sm:inline">
              know what leaving costs
            </span>
          </a>

          <nav aria-label="Primary" className="flex items-center gap-1 sm:ml-4">
            {NAV.map((item) => {
              const active = route === item.route;
              return (
                <a
                  key={item.route}
                  href={item.hash}
                  aria-current={active ? 'page' : undefined}
                  className={`flex min-h-11 items-center rounded-[var(--radius-s)] px-3 text-sm ${
                    active ? 'bg-[var(--raised)] font-medium' : 'text-[var(--muted)] hover:text-[var(--text)]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          <div className="ml-auto flex items-center gap-2">
            <WalletMenu wallet={wallet} onWallet={setWallet} openSignal={connectSignal} />
            <span className="hidden text-xs text-[var(--muted)] md:inline">
              {health
                ? health.mode === 'demo'
                  ? 'Demo data'
                  : 'Live data'
                : healthError
                  ? 'API unreachable'
                  : 'Connecting…'}
            </span>
            <button
              type="button"
              onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} theme`}
              className="flex min-h-11 min-w-11 items-center justify-center rounded-[var(--radius-s)] border border-[var(--line)] text-sm"
            >
              {theme === 'dark' ? '☀' : '☾'}
            </button>
          </div>
        </div>
      </header>

      {health?.mode === 'demo' && (
        <div className="border-b border-[var(--warn)] bg-[var(--warn-bg)]">
          <div className="mx-auto max-w-[1180px] px-4 py-3 text-sm sm:px-6">
            <strong>Demo data.</strong> {health.demoNote}
            {health.samples.length === 0 && ' No samples are recorded yet — run the probe with --save.'}
          </div>
        </div>
      )}

      {healthError && (
        <div className="border-b border-[var(--block)] bg-[var(--block-bg)]">
          <div className="mx-auto max-w-[1180px] px-4 py-3 text-sm sm:px-6">
            <strong>The API is not answering.</strong> {healthError} Start it with{' '}
            <code className="mono">npm run dev</code>.
          </div>
        </div>
      )}

      <main className="mx-auto max-w-[1180px] px-4 py-6 sm:px-6">
        {route === 'landing' && <Landing />}
        {route === 'check' && (
          <Check
            health={health}
            defaultLimitPct={settings.limitPct}
            stressDropPct={settings.stressDropPct}
            wallet={wallet}
            onRequestConnect={() => setConnectSignal((value) => value + 1)}
          />
        )}
        {route === 'services' && <Services />}
{route === 'alerts' && <Alerts />}
        {route === 'wallet' && (
          <Wallet health={health} settings={settings} onSettings={setSettings} />
        )}
        {route === 'portfolio' && <Portfolio settings={settings} />}
        {route === 'how' && <HowItWorks />}
        {route === 'design' && <Design />}
      </main>

      <footer className="mx-auto mt-8 max-w-[1180px] px-4 pb-8 text-xs text-[var(--muted)] sm:px-6">
        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--line)] pt-4">
          <span>
            Data: CoinGecko onchain · Solana RPC · Jupiter. Every figure is labelled with its source
            and timestamp. Missing data is shown as unavailable, never as zero.
          </span>
          <a href="#/design" className="underline underline-offset-2">
            Design system
          </a>
        </div>
      </footer>
    </div>
  );
}