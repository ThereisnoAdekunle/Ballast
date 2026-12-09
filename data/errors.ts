import type { SourceName } from '../core/types.js';

/** A source could not provide this value. This is not the same as an application error. */
export class DataUnavailableError extends Error {
  constructor(
    readonly source: SourceName,
    message: string,
    readonly detail?: string,
  ) {
    super(message);
    this.name = 'DataUnavailableError';
  }
}

/** Configuration is missing, e.g. no CoinGecko key. */
export class ConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConfigError';
  }
}

export class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly url: string,
    readonly body: string,
  ) {
    super(`HTTP ${status} from ${new URL(url).host}`);
    this.name = 'HttpError';
  }
}

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
