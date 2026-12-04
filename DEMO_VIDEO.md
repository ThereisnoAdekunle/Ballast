# Tailguard demo video (3 minutes max)

The landing page plays `/demo/tailguard-intro.mp4` on first visit. Until that file exists, it shows an animated beat-by-beat walkthrough. Record the real video per the roadmap beats and drop it at `web/public/demo/tailguard-intro.mp4` (poster: `web/public/demo/poster.jpg`).

## Capture script (aim 2:45)

| Time | Beat | Shows |
|---|---|---|
| 0:00-0:20 | The problem | A long-tail token that looks fine on price but costs a lot to exit at your size |
| 0:20-0:55 | Check a token | Slider, verdict card, exit-cost curve, -30% / -50% stress cases |
| 0:55-1:25 | Data at work | Signals list with sources and timestamps; CoinGecko liquidity, volume, pool age; Solana RPC checks |
| 1:25-2:05 | Swap guard | Blocked swap, one-tap resize, then a real small swap going through |
| 2:05-2:35 | Wallet dashboard | Connect wallet, Overview, Holdings, click through to Check |
| 2:35-2:50 | The proof | Backtest result (predicted vs. actual slippage), stated honestly |
| 2:50-3:00 | Close | Who it is for, what is next (agent mode), repo link |

## Rules
- Open on the product, not a logo or slide. First 10 seconds show the verdict and the curve.
- Say the CoinGecko role out loud at least once.
- Dark theme, consistent window size, browser chrome and devtools hidden, notifications off.
- Same sample tokens every take; swap uses a small test wallet.
- Clean audio (voiceover recorded separately if noisy), captions on key numbers.
- Length under 3:00 including end card. Confirm the link plays while logged out.