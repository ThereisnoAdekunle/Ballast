import type { ReactNode } from 'react';
import { TailguardMark } from './Icons';

export type AppRoute = '/' | '/wallet' | '/how-it-works' | '/design';

interface NavbarProps {
  route: AppRoute;
  onNavigate: (route: AppRoute) => void;
  isDemoMode: boolean;
  /** Real wallet control + theme toggle, rendered in place of the old demo-wallet block. */
  rightSlot?: ReactNode;
}

export function Navbar({ route, onNavigate, isDemoMode, rightSlot }: NavbarProps) {
  const navItems: { path: AppRoute; label: string }[] = [
    { path: '/', label: 'Check' },
    { path: '/wallet', label: 'My Wallet' },
    { path: '/how-it-works', label: 'How it works' },
  ];

  return (
    <header className="sticky top-0 z-30 border-b border-border bg-bg/95 backdrop-blur-sm">
      {isDemoMode && (
        <div className="border-b border-border bg-surface px-4 py-1.5 text-center text-xs font-mono-num text-muted">
          Demo mode · Recorded fixture data (not live) — add{' '}
          <span className="text-text">COINGECKO_API_KEY</span> in <span className="text-text">.env</span>{' '}
          for live CoinGecko pools
        </div>
      )}

      <div className="max-w-[1240px] mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-4">
        <div className="flex items-center gap-6 overflow-x-auto">
          <button
            type="button"
            onClick={() => onNavigate('/')}
            className="inline-flex items-center gap-2.5 text-base font-semibold tracking-tight text-text shrink-0"
          >
            <TailguardMark size={24} />
            <span>Tailguard</span>
          </button>

          <nav aria-label="Primary navigation" className="flex items-center gap-1 shrink-0">
            {navItems.map((item) => {
              const active = route === item.path;
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => onNavigate(item.path)}
                  aria-current={active ? 'page' : undefined}
                  className={`px-3 py-1.5 text-sm rounded-md interactive-transition whitespace-nowrap ${
                    active
                      ? 'bg-surface-elevated text-text font-medium border border-border-strong'
                      : 'text-muted hover:text-text hover:bg-surface border border-transparent'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
            <button
              type="button"
              onClick={() => onNavigate('/design')}
              aria-current={route === '/design' ? 'page' : undefined}
              className={`px-2.5 py-1.5 text-xs font-mono-num rounded-md interactive-transition whitespace-nowrap ${
                route === '/design'
                  ? 'bg-accent-tint text-accent border border-accent-border'
                  : 'text-text-quiet hover:text-muted border border-transparent'
              }`}
            >
              /design
            </button>
          </nav>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          <div
            className="hidden sm:inline-flex items-center gap-2 px-2.5 py-1 rounded-full border border-border bg-surface text-[11px] font-mono-num text-muted"
            title={
              isDemoMode
                ? 'Running on recorded demo fixtures'
                : 'Connected to live CoinGecko, Solana RPC, and Jupiter feeds'
            }
          >
            <span
              className={`w-1.5 h-1.5 rounded-full ${isDemoMode ? 'bg-warn' : 'bg-clear'}`}
              aria-hidden="true"
            />
            <span>{isDemoMode ? 'Recorded fixture' : 'Live feeds'}</span>
          </div>

          {rightSlot}
        </div>
      </div>
    </header>
  );
}