import { readFile, readdir } from 'node:fs/promises';
import path from 'node:path';
import type { QuoteResult, TokenSnapshot } from '../core/types.js';

export interface Sample {
  mint: string;
  symbol: string | null;
  recordedAt: string;
  note: string;
  snapshot: TokenSnapshot;
  quote: QuoteResult | null;
}

interface SampleFile {
  kind?: string;
  recordedAt?: string;
  note?: string;
  snapshot?: TokenSnapshot;
  quote?: QuoteResult | null;
}

export interface SampleEntry {
  mint: string;
  symbol: string | null;
  recordedAt: string | null;
  file: string;
}

function samplesDir(): string {
  return path.resolve(process.cwd(), 'data/samples');
}

function isTokenSnapshot(value: unknown): value is TokenSnapshot {
  if (typeof value !== 'object' || value === null) return false;
  const snapshot = value as Partial<TokenSnapshot>;
  return typeof snapshot.mint === 'string' && typeof snapshot.symbol === 'object';
}

async function readSampleFile(file: string): Promise<SampleFile | null> {
  try {
    const raw = await readFile(path.join(samplesDir(), file), 'utf8');
    const parsed = JSON.parse(raw) as SampleFile;
    return parsed.kind === 'ballast-sample' && isTokenSnapshot(parsed.snapshot) ? parsed : null;
  } catch {
    return null;
  }
}

/** Recorded probes only. Nothing here is generated at request time. */
export async function loadSample(mint: string): Promise<Sample | null> {
  const parsed = await readSampleFile(`${mint}.json`);
  if (!parsed?.snapshot) return null;
  return {
    mint: parsed.snapshot.mint,
    symbol: parsed.snapshot.symbol.value,
    recordedAt: parsed.recordedAt ?? parsed.snapshot.asOf,
    note: parsed.note ?? 'Recorded from live APIs.',
    snapshot: parsed.snapshot,
    quote: parsed.quote ?? null,
  };
}

export async function listSamples(): Promise<SampleEntry[]> {
  let files: string[];
  try {
    files = (await readdir(samplesDir())).filter((name) => name.endsWith('.json') && name !== 'manifest.json');
  } catch {
    return [];
  }

  const entries = await Promise.all(
    files.map(async (file) => {
      const parsed = await readSampleFile(file);
      if (!parsed?.snapshot) return null;
      return {
        mint: parsed.snapshot.mint,
        symbol: parsed.snapshot.symbol.value,
        recordedAt: parsed.recordedAt ?? null,
        file,
      } satisfies SampleEntry;
    }),
  );
  return entries.filter((entry): entry is SampleEntry => entry !== null);
}
