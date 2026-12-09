import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { ModelInfo } from '../core/types.js';

export interface StoredCalibrationPoint {
  sizeUsd: number;
  costPct: number;
  quotedAt: string;
}

export interface StoredCalibrationSample {
  mint: string;
  symbol: string | null;
  liquidityUsd: number;
  quotes: StoredCalibrationPoint[];
}

export interface StoredModel {
  version: 1;
  fittedAt: string;
  /** cost = coefficient * (size / liquidity) ^ exponent */
  coefficient: number;
  exponent: number;
  fit: {
    points: number;
    tokens: number;
    /** Median absolute error between fitted and quoted cost, in percentage points. */
    medianAbsErrorPct: number;
    maxAbsErrorPct: number;
  };
  samples: StoredCalibrationSample[];
}

function modelPath(): string {
  return path.resolve(process.cwd(), 'data/model.json');
}

function isStoredModel(value: unknown): value is StoredModel {
  if (typeof value !== 'object' || value === null) return false;
  const model = value as Partial<StoredModel>;
  return (
    model.version === 1 &&
    typeof model.fittedAt === 'string' &&
    typeof model.coefficient === 'number' &&
    Number.isFinite(model.coefficient) &&
    model.coefficient > 0 &&
    typeof model.exponent === 'number' &&
    Number.isFinite(model.exponent) &&
    model.exponent > 0
  );
}

/**
 * The fitted model is a committed artifact, not a constant. If it is missing or malformed the
 * engine returns UNAVAILABLE rather than a verdict from made-up parameters.
 */
export async function loadModel(): Promise<ModelInfo | null> {
  const model = await readStoredModel();
  if (!model) return null;

  const fit = model.fit;
  return {
    name: 'calibrated-power-law',
    coefficient: model.coefficient,
    exponent: model.exponent,
    calibrated: true,
    note: `Fitted ${model.fittedAt} from ${fit?.points ?? 0} Jupiter quotes across ${fit?.tokens ?? 0} tokens; median error ${fit?.medianAbsErrorPct ?? 'n/a'} points. Cost compares a Jupiter route with CoinGecko's pool price, so it includes any spread between the two sources.`,
  };
}

export async function readStoredModel(): Promise<StoredModel | null> {
  try {
    const raw = await readFile(modelPath(), 'utf8');
    const parsed: unknown = JSON.parse(raw);
    return isStoredModel(parsed) ? parsed : null;
  } catch {
    return null;
  }
}
