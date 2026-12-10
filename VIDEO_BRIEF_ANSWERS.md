# Ballast intro video — brief answers

Source of truth: this codebase as of commit `672313d`. Anything marked **not built yet** /
**not measured yet** is a gap, not a placeholder number.

## 1. Product truth sheet

1. **One-sentence description:** "Ballast prices the exit before you take it — it shows what a
   long-tail Solana token position will actually cost to sell at your size, with a CLEAR / WARN /
   BLOCK verdict against your own limit." (Tagline in the app: *Price the exit before you take it.*)
2. **Audiences**
   - Long-tail Solana traders checking a position before buying or selling — served (Check page).
   - Solana wallet holders reviewing every holding they own — served (Wallet page).
   - Treasury managers / researchers — **aspirational, not specifically built for.** No
     multi-wallet, export-reporting, or research features ship.
3. **Routes** (hash routing; open on `#/check`)
   | Path | Page | Purpose | Main action | You get back |
   |---|---|---|---|---|
   | `#/check` | Check | Price one token exit at your size | Enter/pick a mint, set size + limit | Verdict, exit-cost %/$, exit-cost curve at current / −30% / −50% liquidity, max safe size, signal list, swap guard |
   | `#/wallet` | My Wallet | See every holding's exit risk + P&L | Connect a wallet or paste an address | Holdings valued (priced ≥ $1 counted), per-holding verdicts, cost basis (entered or onchain-scanned estimate), net P&L, downloadable PnL card |
   | `#/how` | How It Works | Explain the model | Scroll / play explainer | Constant-product diagram, rules, 90s animated explainer |
   | `#/design` | Design Gallery | Internal component states | — | Fixture states of cards/curve (internal only; fixture numbers are **not** product output) |
4. **Deliberately does NOT**
   - Non-custodial: never holds keys or funds. "Ballast never holds a key. Your wallet signs one transaction."
   - Never auto-signs: a swap only proceeds on a live Jupiter quote that agrees with the model; BLOCK disables signing ("Signing is disabled… Resize within safe liquidity").
   - Solana only.
   - No price predictions, no returns promises. Informational tooling only — see §5 disclaimer.
   - Missing data shows `Unavailable`. It never guesses a number.
5. **Limits & rules as implemented**
   - Default exit-impact limit: **5%** (user-selectable 2% / 5% / 10%). Default stress view: −50% (`web/src/design/lib/storage.ts`).
   - Verdict rule (`core/engine.ts` `verdictFor`): cost ≤ limit → **CLEAR**; cost ≤ 2× limit → **WARN**; above 2× limit → **BLOCK** (the "2x BLOCK rule").
   - Stress scenarios: liquidity drops of **−30%** and **−50%**, each re-priced and re-verdicted.
   - Total value counts priced holdings of **≥ $1** only (`core/portfolio.ts`).
   - Portfolio exit cost is withheld (null) if any priced holding's cost is unknown — never understated.
6. **Data sources per signal** (every signal carries source + UTC fetch timestamp on screen)
   - CoinGecko: price, pool liquidity, 24h volume, pool age/identity (`data/snapshot.ts`; CoinGecko required — without a key the snapshot fails honestly).
   - Solana RPC: mint authority, freeze authority, supply, largest token accounts (Top-10 %).
   - Jupiter: live swap quote used by the Swap Guard and to fit the model.
   - Freshness: fetched per request; the UI shows `fetchedAt` per signal. **Cache TTL: not documented in code read for this brief — treat as live-per-request.**
7. **On the current explainer list but NOT shipped / not provable**
   - Beat "The proof — Predicted vs. actual slippage from the backtest": a **smoke backtest ran 2026-12-10** (§2.1, `backtest/report.json`). Quote only those smoke numbers; a full-ladder run is still pending.
   - The explainer's end-card URL is currently `https://ballastfi.vercel.app` (matches `web/index.html` OG tags and `DEMO_VIDEO.md`). Owner has also named `https://ballastfi.brewkeg-pro.app` as canonical in conversation — **unconfirmed which is permanent; do not burn either into video until owner confirms.** If it changes, re-render the end card.

## 2. Real numbers and proof

1. **Backtest:** script exists (`scripts/backtest.ts`): live Jupiter quote ladder per token, odd
   sizes fit / even sizes held out; compares per-token fit, global fit, and the shipped model;
   reports MAE, median error, % within ±25%, verdict agreement at a 2% limit. Command examples:
   `npx tsx scripts/backtest.ts --smoke` · `npx tsx scripts/backtest.ts --from-model`.
   **Measured 2026-12-10T18:07:46Z (smoke run, sizes $500–$10,000; report in `backtest/report.json`):**
   - Shipped model (what the app uses) on 9 held-out points: **MAE 0.19 pp, median abs error 0.11 pp,
     78% within ±25%, verdict match 100% at the 2% limit.**
   - Global fit: MAE 0.16 pp, median 0.11 pp, 89% within ±25%, verdict match 100%.
   - Per-token fit: MAE 0.02 pp, median 0.01 pp, 100% within ±25%, verdict match 100%.
   - Depths captured: BONK $188,763 (quotes 0.16%–0.23%), $WIF $3,344,542 (0.00%–0.02%),
     POPCAT $1,975,466 (0.21%–0.36%). JUP skipped — CoinGecko does not track it.
   Honest caveat for camera: every smoke cost is <0.4%, far under the 2% limit, so verdict
   agreement is easy to get — do not oversell it as a stress test. A full-ladder run at larger
   sizes is **not measured yet**. (Smoke tokens: BONK, WIF, POPCAT, JUP.)
2. **Calibration fit (shipped, committed `data/model.json`):** fitted **2026-12-04T19:02:15Z** from
   **15 Jupiter quotes across 3 tokens** (BONK, $WIF, POPCAT); median absolute error **0.1658 pp**,
   max **4.2257 pp**. Model: `coefficient = 0.03791476918969128`, `exponent = 0.47809536756680515`.
   Note in-product: cost compares a Jupiter route with CoinGecko's pool price, so it includes any
   spread between the two sources.
3. **Canonical example (Check page):** BONK (mint `DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263`),
   calibration sample liquidity **$189,475.71 captured 2026-12-04**. Using the shipped model at that depth:
   - At the **2% limit**: a **$100,000** exit costs **2.79% → BLOCK** (> 2× limit).
   - **Resize to max safe size $49,721.37** → cost **2.00% → CLEAR**.
   - Curve points are exported in `video-assets/bonk-curve.json` (current / −30% / −50% liquidity).
   Honest caveats: liquidity is a 2026-12-04 sample, not today's book — re-capture the live numbers
   at record time (`DEMO_VIDEO.md` is the existing shot list). At the default 5% limit this depth
   needs a very large size to BLOCK, so shoot the BLOCK beat at the 2% limit or on a thinner token
   whose live output actually BLOCKs — never stage a number.
4. **Canonical wallet example:** test wallet `8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2`
   (already named in `DEMO_VIDEO.md` as the demo wallet). **Current holdings / verdicts / basis /
   P&L: not measured yet for this brief** — capture them live during the shoot; an earlier local
   run showed BONK basis/P&L working, but no figure here should be quoted until re-captured.
   Basis method: replay the wallet's token-account history (RPC signatures → txs → balance deltas),
   weighted-average cost of buys, priced at live SOL/USDC; labelled "onchain estimate" with scan
   coverage. Public-RPC history is shallow — full history needs an archival RPC key (§7.3).
5. **Model (mathematically honest curve):**
   `exitCostFraction = coefficient × (sizeUsd / liquidityUsd) ^ exponent`, fitted by least squares
   on `ln(cost) = ln(coefficient) + exponent × ln(size/liquidity)` against live Jupiter quotes
   (`core/exitModel.ts`). Max safe size inverts it:
   `liquidity × (limitFraction / coefficient) ^ (1/exponent)`.
   JSON export: `video-assets/bonk-curve.json`.

## 3. Screens, states and capture

1. **`?demo=1` deterministic mode: not built yet.** Pages hit live APIs; numbers move between frames.
2. **Screenshot set: not built yet.** Target names: `check-block.png`, `check-warn.png`,
   `check-resized-clear.png`, `check-unavailable.png`, `check-error.png`, `wallet-holdings.png`,
   `wallet-pnl-card.png`, `how-it-works.png` (1920×1080 + 2x). The `#/design` gallery can render
   component states without network, but its numbers are fixtures — label any such frame as a mock.
3. **Capture script:** `video-assets/capture.mjs` (Playwright sketch) is provided but
   **Playwright is not installed** (not in `package.json`) and the script is **untested**. `npm i -D playwright && npx playwright install chromium` first.
4. **Isolated component route `/__video/...`: not built yet.** Closest existing surface: `#/design`.
5. **PnL card:** generated in-app from the Wallet page holding detail ("Download PnL card") —
   no standalone committed PNG yet; download one from the canonical wallet during the shoot.
6. **Load animations / timings:** entry explainer gate first (90s three.js tour; Skip intro, or auto hands off at tour end;
 skipped for `?record=1` and reduced-motion), then the preloader holds ≤3s with a 220ms
 lift-out (wait ≥ 3.5s or
   set `prefers-reduced-motion` for capture). Check-page numbers debounce
   280ms; idle token rotation every 5s on `#/check` — disable/auto-advance awareness needed for
   frame-accurate capture. Verdict reveal: 200ms fade. Lenis smooth scroll is on.

## 4. Brand and design system

1. **Tokens:** `web/src/styles/tokens.css` is source of truth (mirrors `DESIGN.md` v2):
   `--bg #090d12`, `--surface #0f151d`, `--raised #151d27`, `--text #e8eef5`, `--muted #94a3b8`,
   `--accent #22d3ee` (cyan), `--clear #22c55e`, `--warn #f59e0b`, `--block #ef4444`, hairlines
   `--border #1e2936`; radii 6 / 10 / 14px; spacing scale 4–64. A `glass` class name appears only
   inside `ThreeExplainer.tsx` (caption overlays over the 3D scene); no `.glass` definition was
   found in `web/src/styles/*.css` — not a general product surface style, do not build on it.
2. **Fonts:** Inter (UI) + JetBrains Mono (numbers) are named in CSS, but **no font files are
   bundled in the repo** — the stack falls back to system fonts. Both families are OFL-licensed
   upstream (verify before embedding in a render).
3. **Semantic colors:** CLEAR = green `#22c55e`, WARN = amber `#f59e0b`, BLOCK = red `#ef4444`.
   Status colors are verdict-only — never decorative. Accent cyan is for interactive/metrics only.
4. **Logo:** shipped lockup is the **Waterline** mark (ring + ballast segment) inline in the header
   next to "Ballast", plus `/logo.svg` as favicon/OG image. If VATER switches concepts, header,
   favicon and OG all change together.
5. **Name style:** "Ballast" sentence case. Tagline as shipped: **"Price the exit before you take it."**
6. **End-card URL:** code/OG/explainer currently say `https://ballastfi.vercel.app`; owner has
   separately stated `https://ballastfi.brewkeg-pro.app` is canonical. **Unconfirmed — owner
   must confirm the permanent domain before any URL is burned into video.**

## 5. Voice, wording and legal guardrails

1. **Exact wording:** `CLEAR` · `WARN` · `BLOCK` · `Unavailable` (capital U, never `0` or `—`) ·
   `onchain estimate` / `estimated` on every modelled figure · "Using onchain estimate" coverage
   line ("N transactions scanned since <date>") when shown.
2. **Must NOT claim:** returns/profits, "safe"/"rug-proof"/guaranteed exits, or any number not
   produced by the live app on camera. Estimates keep their label on screen.
3. **Required disclaimer (already in-app on How It Works):** "Informational tooling only. Not
   financial advice." Carry the same line in the video end card / description.
4. **Partner naming:** CoinGecko, Jupiter and Solana are named in-product as data sources with
   per-signal source labels. **Logo usage rights: not cleared in-repo** — name-only mention is the
   safe default; do not burn partner logos into frames without permission.

## 6. Where the video will live

- Landing-page hero: `/demo/ballast-intro.mp4` + `poster.jpg` (not yet produced; until it exists
  the page shows the animated explainer). Hero = autoplay/muted → captions carry the numbers.
- Hackathon submission (Long Tail: A Solana Hackathon, Superteam Earn): demo video **up to 3
  minutes**; existing shot list aims 2:45 (`DEMO_VIDEO.md`). A 90–120s cut fits inside that.
- **Deadline: 15 December 2026, 23:59 UTC** (per `DESIGN.md` hackathon reminder).
- Format per `DEMO_VIDEO.md`: 1080p, 16:9, H.264 MP4. **9:16 cut: not specified anywhere — confirm before assuming.**

## 7. Technical hand-off

1. Everything under `video-assets/` — see its `README.md`.
2. Node: `>=20` per `engines` in `package.json`. **Playwright/Puppeteer: not installed.**
3. Login/wallet/API keys:
   - No login. Wallet connection is optional; paste-address works without connecting.
   - Check page needs no wallet (defaults to BONK) — good for capture.
   - Live data needs server-side env only: CoinGecko API key (**private, .env/server env — never
     commit or ship client-side**) and optionally an archival `SOLANA_RPC_URL` (Helius) for deep
     basis history; public RPC gives shallow history and honest `Unavailable`/partial results.
   - **Demo-mode bypass: not built yet** — there is no fixture mode; capture against a local dev
     server (`npm run dev`) or production as-is. Note production may run demo-mode on some hosts.
