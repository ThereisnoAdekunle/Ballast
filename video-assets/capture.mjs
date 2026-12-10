// Ballast video capture — SKETCH, UNTESTED.
// Playwright is NOT installed in this repo. Before use:
//   npm i -D playwright && npx playwright install chromium
// Run a dev server first (npm run dev) or point BASE at production.
// Pages hit LIVE APIs — numbers will differ frame to frame. There is no
// ?demo=1 deterministic mode yet (see VIDEO_BRIEF_ANSWERS.md section 3).
import { chromium } from 'playwright';

const BASE = process.env.BALLAST_BASE_URL ?? 'http://localhost:5173';
const SHOTS = [
  { name: 'check-default.png', hash: '#/check' },
  { name: 'wallet.png', hash: '#/wallet' },
  { name: 'how-it-works.png', hash: '#/how' },
];

const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 2,
  reducedMotion: 'reduce', // kills the entry-video gate wait and the ≤3s preloader for capture; click Skip if the gate shows
});
for (const shot of SHOTS) {
  await page.goto(`${BASE}/${shot.hash}`, { waitUntil: 'networkidle', timeout: 60_000 });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: new URL(`./${shot.name}`, import.meta.url).pathname });
  console.log('captured', shot.name);
}
await browser.close();
