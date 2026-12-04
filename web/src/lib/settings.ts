/**
 * Preferences that follow the user between screens: the default exit-cost limit and which
 * liquidity shock the stress table highlights.
 *
 * Stored in this browser only. Nothing here is sent to the API, and nothing is assumed from
 * it: an unreadable or blocked store falls back to the defaults rather than failing the screen.
 */

export interface Settings {
  /** Default limit, in percent of position size. */
  limitPct: number;
  /** Liquidity drop, as a fraction of pool depth, to highlight in the stress table. */
  stressDropPct: number;
}

/** The drops the engine tests by default, so only these can be highlighted. */
export const STRESS_OPTIONS = [0.3, 0.5] as const;

export const DEFAULT_SETTINGS: Settings = { limitPct: 2, stressDropPct: 0.5 };

const KEY = 'tailguard-settings';

function isStressOption(value: unknown): value is number {
  return typeof value === 'number' && (STRESS_OPTIONS as readonly number[]).includes(value);
}

export function readSettings(): Settings {
  try {
    const raw = window.localStorage.getItem(KEY);
    if (!raw) return DEFAULT_SETTINGS;
    const parsed = JSON.parse(raw) as Partial<Settings>;
    return {
      limitPct:
        typeof parsed.limitPct === 'number' && Number.isFinite(parsed.limitPct) && parsed.limitPct > 0
          ? parsed.limitPct
          : DEFAULT_SETTINGS.limitPct,
      stressDropPct: isStressOption(parsed.stressDropPct)
        ? parsed.stressDropPct
        : DEFAULT_SETTINGS.stressDropPct,
    };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function writeSettings(next: Settings): void {
  try {
    window.localStorage.setItem(KEY, JSON.stringify(next));
  } catch {
    // Storage can be blocked; the choice still applies for this page view.
  }
}