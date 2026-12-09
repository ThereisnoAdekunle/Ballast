/**
 * Renders a shareable 1200x630 PNG of one position's exit picture. Every number on the card
 * carries its source and a UTC timestamp in the footer: prices are CoinGecko's, the exit cost
 * is Ballast's model estimate, and the P&L is only printed when the user entered a cost basis.
 * Missing values render as "Unavailable" — never as a guess or a zero.
 */

export interface PnlCardData {
  symbol: string;
  mint: string;
  amountHeld: number;
  priceUsd: number | null;
  valueUsd: number | null;
  exitCostUsd: number | null;
  exitCostPct: number | null;
  proceedsUsd: number | null;
  /** Only known when the user typed it; null keeps the P&L Unavailable. */
  basisUsd: number | null;
  pnlUsd: number | null;
  pnlPct: number | null;
  /** Provenance line for the basis figure, e.g. "entered by you" or "onchain estimate". */
 basisLabel?: string;
 verdict: 'CLEAR' | 'WARN' | 'BLOCK' | null;
  generatedAtIso: string;
}

const WIDTH = 1200;
const HEIGHT = 630;
const PAD = 72;

const SANS = "Inter, system-ui, -apple-system, 'Segoe UI', sans-serif";
const MONO = "'JetBrains Mono', ui-monospace, SFMono-Regular, Menlo, monospace";

function cssVar(name: string, fallback: string): string {
  const value = getComputedStyle(document.documentElement).getPropertyValue(name).trim();
  return value.length > 0 ? value : fallback;
}

function fmtUsd(value: number | null, digits = 2): string {
  if (value === null || !Number.isFinite(value)) return 'Unavailable';
  return `$${value.toLocaleString(undefined, { maximumFractionDigits: digits })}`;
}

function fmtAmount(value: number): string {
  return value.toLocaleString(undefined, { maximumFractionDigits: value < 1 ? 6 : 2 });
}

export function buildPnlCanvas(data: PnlCardData): HTMLCanvasElement {
  const canvas = document.createElement('canvas');
  canvas.width = WIDTH;
  canvas.height = HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas is unavailable in this browser.');

  const bg = cssVar('--bg', '#0a0d12');
  const text = cssVar('--text', '#e6edf3');
  const muted = cssVar('--muted', '#7d8a99');
  const border = cssVar('--border', '#232b36');
  const accent = cssVar('--accent', '#2dd4bf');
  const clear = cssVar('--clear', '#34d399');
  const warn = cssVar('--warn', '#fbbf24');
  const block = cssVar('--block', '#f87171');

  ctx.fillStyle = bg;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
  ctx.strokeStyle = border;
  ctx.lineWidth = 2;
  ctx.strokeRect(1, 1, WIDTH - 2, HEIGHT - 2);

  ctx.textBaseline = 'alphabetic';

  // Header: wordmark left, token right.
  ctx.fillStyle = accent;
  ctx.font = `600 26px ${MONO}`;
  ctx.textAlign = 'left';
  ctx.fillText('BALLAST', PAD, PAD + 8);
  ctx.fillStyle = muted;
  ctx.font = `400 20px ${MONO}`;
  ctx.textAlign = 'right';
  ctx.fillText(
    `${data.symbol.slice(0, 12)} · ${data.mint.slice(0, 4)}…${data.mint.slice(-4)}`,
    WIDTH - PAD,
    PAD + 8,
  );
  ctx.textAlign = 'left';

  ctx.strokeStyle = border;
  ctx.beginPath();
  ctx.moveTo(PAD, PAD + 40);
  ctx.lineTo(WIDTH - PAD, PAD + 40);
  ctx.stroke();

  // Left column: the position, one labeled number per row.
  const exitCost =
    data.exitCostUsd === null && data.exitCostPct === null
      ? 'Unavailable'
      : `${fmtUsd(data.exitCostUsd, 0)}${data.exitCostPct !== null ? ` · ${data.exitCostPct.toFixed(2)}%` : ''}`;
  const rows: [string, string][] = [
    ['Amount held', fmtAmount(data.amountHeld)],
    ['Price', fmtUsd(data.priceUsd, 6)],
    ['Position value', fmtUsd(data.valueUsd, 2)],
    ['Exit cost (est.)', exitCost],
    ['Proceeds if sold now', fmtUsd(data.proceedsUsd, 2)],
  ];
  let y = PAD + 116;
  for (const [label, value] of rows) {
    ctx.fillStyle = muted;
    ctx.font = `400 20px ${SANS}`;
    ctx.fillText(label, PAD, y);
    ctx.fillStyle = text;
    ctx.font = `500 26px ${MONO}`;
    ctx.textAlign = 'right';
    ctx.fillText(value, PAD + 500, y);
    ctx.textAlign = 'left';
    y += 58;
  }

  // Right: net P&L, or an honest Unavailable.
  ctx.textAlign = 'right';
  ctx.fillStyle = muted;
  ctx.font = `400 20px ${SANS}`;
  ctx.fillText(
    data.basisUsd === null ? 'Net P&L · cost basis not entered' : 'Net P&L vs cost basis',
    WIDTH - PAD,
    PAD + 116,
  );

  ctx.fillStyle = data.pnlUsd === null ? muted : data.pnlUsd >= 0 ? clear : block;
  ctx.font = `700 64px ${MONO}`;
  ctx.fillText(data.pnlUsd === null ? 'Unavailable' : fmtUsd(data.pnlUsd, 2), WIDTH - PAD, PAD + 196);

  if (data.pnlPct !== null) {
    ctx.font = `500 28px ${MONO}`;
    ctx.fillText(`${data.pnlPct >= 0 ? '+' : ''}${data.pnlPct.toFixed(2)}%`, WIDTH - PAD, PAD + 240);
  }
  if (data.basisUsd !== null) {
    ctx.fillStyle = muted;
    ctx.font = `400 20px ${SANS}`;
    ctx.fillText(`Cost basis ${fmtUsd(data.basisUsd, 2)} · ${data.basisLabel ?? 'entered by you'}`, WIDTH - PAD, PAD + 280);
  }

  // Verdict line.
  const verdictColor =
    data.verdict === 'CLEAR' ? clear : data.verdict === 'BLOCK' ? block : data.verdict === 'WARN' ? warn : muted;
  ctx.fillStyle = verdictColor;
  ctx.font = `600 22px ${MONO}`;
  ctx.fillText(`EXIT VERDICT · ${data.verdict ?? 'UNAVAILABLE'}`, WIDTH - PAD, HEIGHT - PAD - 48);

  // Footer: sources and time, so the card can be judged on its own.
  ctx.textAlign = 'left';
  ctx.fillStyle = muted;
  ctx.font = `400 18px ${SANS}`;
  ctx.fillText(
    `Prices: CoinGecko · Exit cost: Ballast model estimate · ${data.generatedAtIso.replace('T', ' ').slice(0, 19)} UTC`,
    PAD,
    HEIGHT - PAD - 10,
  );

  return canvas;
}

export async function downloadPnlCard(data: PnlCardData): Promise<void> {
  try {
    await document.fonts?.ready;
  } catch {
    // Fonts may not be trackable here; the canvas falls back to system faces either way.
  }
  const canvas = buildPnlCanvas(data);
  const stamp = data.generatedAtIso.slice(0, 10);
  const symbol = data.symbol.replace(/[^A-Za-z0-9_-]+/g, '').slice(0, 12) || 'token';
  const link = document.createElement('a');
  link.download = `ballast-${symbol}-pnl-${stamp}.png`;
  link.href = canvas.toDataURL('image/png');
  link.click();
}