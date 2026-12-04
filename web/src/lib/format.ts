/** Formatting helpers. Every figure in the UI goes through one of these so units stay honest. */

export function usd(value: number | null, options: { decimals?: number } = {}): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  const abs = Math.abs(value);
  if (options.decimals !== undefined) {
    return `$${value.toLocaleString('en-US', {
      minimumFractionDigits: options.decimals,
      maximumFractionDigits: options.decimals,
    })}`;
  }
  if (abs >= 1_000_000_000) return `$${(value / 1_000_000_000).toFixed(2)}B`;
  if (abs >= 1_000_000) return `$${(value / 1_000_000).toFixed(2)}M`;
  if (abs >= 10_000) return `$${(value / 1_000).toFixed(1)}k`;
  if (abs >= 100) return `$${Math.round(value).toLocaleString('en-US')}`;
  return `$${value.toFixed(2)}`;
}

export function pct(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return `${value.toFixed(digits)}%`;
}

export function shortAddress(address: string): string {
  return address.length <= 10 ? address : `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** Times are shown in UTC with an explicit label, matching the source timestamps. */
export function utcTime(iso: string | null): string {
  if (!iso) return 'unknown time';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const time = date.toLocaleTimeString('en-GB', {
    timeZone: 'UTC',
    hour: '2-digit',
    minute: '2-digit',
  });
  return `${time} UTC`;
}

export function utcDateTime(iso: string | null): string {
  if (!iso) return 'unknown time';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  return `${date.toLocaleDateString('en-GB', { timeZone: 'UTC', day: '2-digit', month: 'short' })} · ${utcTime(iso)}`;
}

export function num(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return value.toLocaleString('en-US', { maximumFractionDigits: digits });
}

/** "3.2 h" under a day, then days. */
export function durationDays(days: number | null): string {
  if (days === null || !Number.isFinite(days)) return 'Unavailable';
  if (days < 1) return `${(days * 24).toFixed(1)} h`;
  return `${days < 10 ? days.toFixed(1) : Math.round(days).toString()} d`;
}
