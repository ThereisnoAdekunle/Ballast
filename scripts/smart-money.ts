/**
 * Smart-money exit signal job.
 *
 * 1. Snapshots top holders for each mint in TRACKED_MINTS.
 * 2. Diffs against the previous snapshot; flags mints where a top holder sold > SELL_THRESHOLD_PCT.
 * 3. POSTs an alert to WEBHOOK_URL (Slack/Discord/Telegram) for each flag.
 *
 * Run on a cron (e.g. every 4h): `npx tsx scripts/smart-money.ts`
 * Store snapshots in data/smart-money/<mint>.json (gitignored) or a DB.
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { getTokenSnapshot } from '../data/snapshot.js';

const TRACKED_MINTS = (process.env.TRACKED_MINTS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
const SELL_THRESHOLD_PCT = Number(process.env.SELL_THRESHOLD_PCT ?? 5);
const WEBHOOK_URL = process.env.SMART_MONEY_WEBHOOK_URL ?? '';
const STORE_DIR = path.resolve(process.cwd(), 'data', 'smart-money');

interface HolderSnap { address: string; pct: number; }
interface Snapshot { mint: string; takenAt: string; holders: HolderSnap[]; }

async function loadPrev(mint: string): Promise<Snapshot | null> {
  try { return JSON.parse(await readFile(path.join(STORE_DIR, `${mint}.json`), 'utf8')) as Snapshot; }
  catch { return null; }
}

async function fetchTopHolders(mint: string): Promise<HolderSnap[]> {
  const snap = await getTokenSnapshot(mint);
  return (snap.topHolders?.value ?? []).map((h) => ({ address: h.address, pct: h.pct }));
}

async function notify(mint: string, seller: string, dropPct: number): Promise<void> {
  if (!WEBHOOK_URL) { console.log(`[alert] ${mint} ${seller} sold ${dropPct.toFixed(2)}%`); return; }
  await fetch(WEBHOOK_URL, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ content: `🚨 ${mint}: top holder ${seller.slice(0, 6)}… sold ${dropPct.toFixed(2)}% of supply` }),
  });
}

async function main(): Promise<void> {
  await mkdir(STORE_DIR, { recursive: true });
  for (const mint of TRACKED_MINTS) {
    const holders = await fetchTopHolders(mint);
    const prev = await loadPrev(mint);
    const now: Snapshot = { mint, takenAt: new Date().toISOString(), holders };
    if (prev) {
      const prevMap = new Map(prev.holders.map((h) => [h.address, h.pct]));
      for (const h of holders) {
        const before = prevMap.get(h.address);
        if (before !== undefined && before - h.pct >= SELL_THRESHOLD_PCT) {
          await notify(mint, h.address, before - h.pct);
        }
      }
    }
    await writeFile(path.join(STORE_DIR, `${mint}.json`), JSON.stringify(now, null, 2));
    console.log(`snapshot ${mint}: ${holders.length} holders`);
  }
}

main().catch((e) => { console.error(e); process.exitCode = 1; });