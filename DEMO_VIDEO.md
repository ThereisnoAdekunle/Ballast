# Ballast demo video (3 minutes max)

The landing page plays `/demo/ballast-intro.mp4` on first visit. Until that file exists, it shows an animated beat-by-beat walkthrough. Record the real video per the roadmap beats and drop it at `web/public/demo/ballast-intro.mp4` (poster: `web/public/demo/poster.jpg`).

## Capture script (aim 2:45)

Record at https://ballast-smoky.brewkeg-pro.app (production, real data). Use the
test wallet `8NyaPDJeC2eaBGpkRpZKnD9S448AZGgjSvumFe92DRK2` unless noted.

| Time | Beat | Shows (exact clicks) |
|---|---|---|
| 0:00-0:15 | The problem | `#/check` already loaded at a size that BLOCKs. Cursor rests on verdict + hero stats. Caption: "Price looks fine. Exiting doesn't." |
| 0:15-0:50 | Check a token | Drag size slider down until verdict flips; hover the exit-cost curve; click `-30% liq` then `-50% liq` toggles. Readout bar updates live. |
| 0:50-1:15 | Data at work | Scroll to Signals list. Cursor over each source/timestamp row. Voiceover names CoinGecko (liquidity/volume/pool age) + Solana RPC once. |
| 1:15-1:50 | Swap guard | Push size back into BLOCK. Sample shows "Signing is disabled… Resize within safe liquidity". Click **Resize to max safe size** → verdict clears. Do NOT sign on camera unless using the funded test wallet for a tiny swap; if signing, show the wallet prompt but cancel, or clip the Solscan tx link from a completed take. |
| 1:50-2:10 | Wallet (paste address) | Nav → Wallet. Paste test address → stats load: Total value (priced $1+ rule), Exit cost if sold now, Holdings at risk. Open a holding row. |
| 2:10-2:30 | Onchain P&L (new) | In holding detail: Cost basis = Unavailable → click **Use onchain estimate** → fills with coverage note ("N transactions scanned since <date>"). Net P&L $/% appears. Click **Download PnL card** and flash the downloaded card. If the scan returns Unavailable on the test wallet for that token, switch to BONK (verified priced) — never fake a number. |
| 2:30-2:45 | Close | Back to Check with the same token. End card: "Price the exit before you take it." + URL. No logo intro. |

## Rules
- Open on the product, not a logo or slide. First 10 seconds show the verdict and the curve.
- Say the CoinGecko role out loud at least once.
- Dark theme, consistent window size, browser chrome and devtools hidden, notifications off.
- Same sample tokens every take; swap uses a small test wallet.
- Clean audio (voiceover recorded separately if noisy), captions on key numbers.
- Length under 3:00 including end card. Confirm the link plays while logged out.
- Real data only. Every number on screen must come from the live app; estimates keep their "Estimate" labels on screen. If onchain estimate returns Unavailable for the demo token, pick BONK — do not stage a number.
- 1080p, 16:9. Export H.264 mp4; poster.jpg = frame at 0:10 (verdict + curve visible).
- Drop files at `web/public/demo/ballast-intro.mp4` and `web/public/demo/poster.jpg` (exact names — IntroVideo probes these; delete the stale `tailguard-intro.mp4` name in demo/README.txt).