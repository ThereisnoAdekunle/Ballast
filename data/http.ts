import { HttpError } from './errors.js';

interface CacheEntry {
  expiresAt: number;
  value: unknown;
}

const cache = new Map<string, CacheEntry>();
const inflight = new Map<string, Promise<unknown>>();

export interface FetchJsonOptions {
  method?: 'GET' | 'POST';
  headers?: Record<string, string>;
  body?: string;
  timeoutMs?: number;
  retries?: number;
  /** In-memory cache key. Omit to disable caching. */
  cacheKey?: string;
  cacheTtlMs?: number;
}

const RETRYABLE = new Set([408, 425, 429, 500, 502, 503, 504]);

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function readCache<T>(key: string): T | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (hit.expiresAt <= Date.now()) {
    cache.delete(key);
    return undefined;
  }
  return hit.value as T;
}

function writeCache(key: string, value: unknown, ttlMs: number): void {
  cache.set(key, { expiresAt: Date.now() + ttlMs, value });
}

/**
 * Fetch JSON with a timeout, bounded retries for transient failures, and optional caching.
 * 4xx responses other than 408/425/429 are surfaced immediately: they are usually a bad
 * request or a plan restriction, not a temporary outage.
 */
export async function fetchJson<T>(url: string, options: FetchJsonOptions = {}): Promise<T> {
  const {
    method = 'GET',
    headers = {},
    body,
    timeoutMs = 15_000,
    retries = 2,
    cacheKey,
    cacheTtlMs = 60_000,
  } = options;

  if (cacheKey) {
    const cached = readCache<T>(cacheKey);
    if (cached !== undefined) return cached;

    const pending = inflight.get(cacheKey);
    if (pending) return pending as Promise<T>;
  }

  const run = async (): Promise<T> => {
    let lastError: unknown;

    for (let attempt = 0; attempt <= retries; attempt += 1) {
      try {
        const response = await fetch(url, {
          method,
          headers: {
            accept: 'application/json',
            'user-agent': 'ballast/0.1',
            ...headers,
          },
          body,
          signal: AbortSignal.timeout(timeoutMs),
        });

        if (!response.ok) {
          const text = await response.text().catch(() => '');
          const error = new HttpError(response.status, url, text.slice(0, 2_000));
          if (!RETRYABLE.has(response.status) || attempt === retries) throw error;
          lastError = error;

          const retryAfter = Number(response.headers.get('retry-after'));
          const delay = Number.isFinite(retryAfter) && retryAfter > 0
            ? Math.min(retryAfter * 1_000, 5_000)
            : Math.min(600 * 2 ** attempt, 5_000);
          await sleep(delay);
          continue;
        }

        return (await response.json()) as T;
      } catch (error) {
        lastError = error;
        if (attempt === retries) throw error;
        const status = error instanceof HttpError ? error.status : 0;
        if (status && !RETRYABLE.has(status)) throw error;
        await sleep(600 * 2 ** attempt);
      }
    }

    throw lastError instanceof Error ? lastError : new Error('Request failed');
  };

  const promise = run();
  if (!cacheKey) return promise;

  inflight.set(cacheKey, promise);
  try {
    const value = await promise;
    writeCache(cacheKey, value, cacheTtlMs);
    return value;
  } finally {
    inflight.delete(cacheKey);
  }
}

/** Exposed for tests and the probe script. */
export function clearHttpCache(): void {
  cache.clear();
  inflight.clear();
}
