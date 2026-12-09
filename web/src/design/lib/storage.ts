import type { ExitLimitPct, HistoryEntry, UserSettings } from '../types/ui';

const SETTINGS_KEY_PREFIX = 'ballast:settings:';
const HISTORY_KEY_PREFIX = 'ballast:history:';

export const DEFAULT_SETTINGS: UserSettings = {
  defaultLimitPct: 5,
  defaultStress: 'drop50',
};

export function loadSettings(walletKey: string): UserSettings {
  try {
    const raw = localStorage.getItem(`${SETTINGS_KEY_PREFIX}${walletKey}`);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw);
    const limit: ExitLimitPct =
      parsed.defaultLimitPct === 2 || parsed.defaultLimitPct === 10 ? parsed.defaultLimitPct : 5;
    const stress = parsed.defaultStress === 'drop30' ? 'drop30' : 'drop50';
    return { defaultLimitPct: limit, defaultStress: stress };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function saveSettings(walletKey: string, settings: UserSettings): void {
  try {
    localStorage.setItem(`${SETTINGS_KEY_PREFIX}${walletKey}`, JSON.stringify(settings));
  } catch {
    // ignore storage quota errors
  }
}

export function loadHistory(walletKey: string): HistoryEntry[] {
  try {
    const raw = localStorage.getItem(`${HISTORY_KEY_PREFIX}${walletKey}`);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function appendHistory(walletKey: string, entry: Omit<HistoryEntry, 'id'>): HistoryEntry[] {
  const next: HistoryEntry[] = [
    { ...entry, id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}` },
    ...loadHistory(walletKey),
  ].slice(0, 50);
  try {
    localStorage.setItem(`${HISTORY_KEY_PREFIX}${walletKey}`, JSON.stringify(next));
  } catch {
    // ignore storage quota errors
  }
  return next;
}

export function clearHistory(walletKey: string): void {
  try {
    localStorage.removeItem(`${HISTORY_KEY_PREFIX}${walletKey}`);
  } catch {
    // ignore
  }
}

const BASIS_KEY_PREFIX = 'ballast:basis:';

/**
 * What the user says they paid for a position, in USD, or null when they have not entered one.
 * Acquisition cost is not on-chain data, so Ballast only ever knows what the user types here.
 */
export function loadBasis(mint: string): number | null {
  try {
    const raw = localStorage.getItem(`${BASIS_KEY_PREFIX}${mint}`);
    if (raw === null) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
  } catch {
    return null;
  }
}

export function saveBasis(mint: string, usd: number | null): void {
  try {
    if (usd === null) localStorage.removeItem(`${BASIS_KEY_PREFIX}${mint}`);
    else localStorage.setItem(`${BASIS_KEY_PREFIX}${mint}`, String(usd));
  } catch {
    // ignore storage quota errors
  }
}
