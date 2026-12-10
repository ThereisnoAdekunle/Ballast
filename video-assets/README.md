# video-assets

Everything the video producer needs that already exists. Gaps are listed, not hidden.
Full context: `../VIDEO_BRIEF_ANSWERS.md`. Existing shot list: `../DEMO_VIDEO.md`.

| File | What it is |
|---|---|
| `bonk-curve.json` | Exit-cost curve points (current / −30% / −50% liquidity) from the shipped fitted model at BONK's 2026-12-04 sample depth ($189,475.71). Model-derived, NOT live-current. |
| `capture.mjs` | Playwright capture sketch — **untested, Playwright not installed yet** (`npm i -D playwright && npx playwright install chromium`). |
| `logo.svg` | Waterline mark (copy of `web/public/logo.svg`, metadata-stripped, `currentColor`). |

Not built yet:

- Screenshots (`check-block.png` etc.) — none captured.
- `?demo=1` deterministic mode / `/__video/...` route.
- Standalone PnL card PNG — download one in-app from the Wallet page during the shoot.
- Backtest results — smoke run measured 2026-12-10 (`../backtest/report.json`); full-ladder run not measured yet.
- Final video file — `web/public/demo/ballast-intro.mp4` does not exist yet.
