# Tailguard: Build Roadmap (for Claude Code)

Exit-risk checker for long-tail Solana tokens, with a wallet dashboard. Built for the Superteam x CoinGecko **Long Tail** hackathon, **Trading & Financial Markets** track.

- **Status:** registered for hackathon API access (confirmation received Dec 2). The CoinGecko API key is emailed to the address used at signup.
- **Start:** Dec 2, 2026. **Target submit:** Dec 14. **Hard deadline:** Dec 15, 23:59 UTC. Dec 15 is buffer only.
- **Analyst access ends:** Dec 31, 2026.
- **Submit on:** Superteam Earn. Needs a public GitHub repo, a demo video of 3 minutes or less, project name, the role of the CoinGecko API, how it uses Solana, and team X handles.
- **Share progress on X** and tag @coingecko_api and @superteam.
- **Reference UI:** `tailguard-full-demo.html` (interactive mock with fake numbers: navbar, Check, My Wallet dashboard, swap guard). The real build reproduces its flow with live data.
- **Design system:** `DESIGN.md` (tokens, type, components, states, accessibility). Build the UI from it; the demo shows the flow, DESIGN.md sets the final look.

## The product in one sentence

"Before you buy a long-tail Solana token, see what it costs to get out at your size, and what happens if liquidity vanishes. Then see the same for everything you hold."

## Screens (match the reference demo)

- **Navbar:** logo, Check, My Wallet, How it works, Connect wallet button (shows address when connected).
- **Check:** token picker or address input, position-size slider, limit selector (2/5/10%), verdict card (CLEAR / WARN / BLOCK), exit-cost curve (current, -30%, -50% liquidity), signals list with source and timestamp, swap guard.
- **My Wallet** (needs a connected wallet), sidebar sections:
  - **Overview:** total value, estimated cost to exit everything, count of holdings in WARN or BLOCK, riskiest holding, exit cost by holding, "Needs attention".
  - **Holdings:** table with value, exit cost, max safe size, stress case, verdict, and a Check button.
  - **Alerts:** rules (holding above limit, freeze authority re-enabled, liquidity drop).
  - **History:** checks, blocked swaps and swaps.
  - **Settings:** default limit, stress scenario.
- **How it works:** three steps, data sources, method, non-custodial note, "not financial advice".

## Judging criteria (build against these)

1. **Usefulness:** specific user (small-cap Solana traders, small treasuries). Would they use it next week? The wallet dashboard is the answer to this.
2. **CoinGecko data at work:** data drives every number.
3. **Execution:** works end to end, a judge can run it from the README.
4. **Solana integration:** on-chain reads, wallet, token balances, Jupiter swap, optional Blink.
5. **Design and demo:** clear UX, clear 3-minute story.

Track lens: numbers must be right and risk must be visible. The backtest is the proof.

## Rules for Claude Code in this repo

- **No invented data.** Every number shown carries its source (CoinGecko, Solana RPC or Jupiter) and a timestamp. Mock data only in tests and clearly labeled demo fixtures.
- **Keep the CoinGecko API key private.** It lives in `.env` only, is never committed, and is never shipped in the client bundle. All CoinGecko calls go through a thin server or serverless proxy. Provide `.env.example`.
- **Verify APIs, do not assume.** CoinGecko endpoints, response shapes and rate limits, and the Jupiter API, must be checked against current docs and a real response in Phase 0. The plan gives REST and WebSocket, no webhooks, so alerts are evaluated by polling or on page load.
- **If an endpoint lacks the data, drop the signal.** Do not patch gaps with other vendors. Label estimates as estimates.
- **Core logic is pure TypeScript with tests.** The risk engine takes plain inputs and returns plain outputs, so it can be backtested without the UI and reused by the dashboard.
- **Judges must be able to run it.** README includes a clearly labeled demo mode that uses recorded sample data, so it runs without a CoinGecko key.
- **Small commits, one phase at a time.** After each phase run the checkpoint and report what passed and what did not.
- Dev machine is Windows with Git Bash and VS Code: prefer Node scripts over bash-only scripts.

## Repo layout

```
tailguard/
  README.md              judge-facing: what, why, how to run, data sources, backtest
  ROADMAP.md             this file
  .env.example
  core/                  pure TS: slippage model, max safe size, flags, verdicts (+ tests)
  data/                  coingecko.ts, solana.ts, jupiter.ts, samples/ (recorded responses)
  api/                   thin proxy that holds the CoinGecko key
  scripts/               probe.ts, backtest.ts
  web/                   React + Vite app (Check, My Wallet, How it works)
  backtest/              token list + results (csv/json)
```

## Schedule at a glance

| Dates | Phase |
|---|---|
| Dec 2-3 | 0. Validate data |
| Dec 4-6 | 1. Exit-risk engine + backtest |
| Dec 7-8 | 2. Execution guard (real swap) |
| Dec 9-10 | 3. Check screen |
| Dec 10-12 | 4. Wallet dashboard |
| Dec 13-14 | 5. Ship: demo video, README, X post, submit |
| Dec 15 | Buffer only |

## Phase 0: Validate data (Dec 2-3)

**Goal:** know exactly what data exists before designing around it.

- [x] Register for hackathon API access (done Dec 2).
- [ ] Get the API key from the confirmation email; store it in `.env` (gitignored).
- [ ] Read the Builder Kit and tracks page.
- [ ] Scaffold repo, TypeScript, Vitest, Vite.
- [ ] `scripts/probe.ts <mint>`: print price, pool liquidity, volume, pool age (CoinGecko), mint and freeze authority and top holders (Solana RPC), and a Jupiter quote.
- [ ] Also probe: can we map a wallet's token balances to CoinGecko data by mint? What are the rate limits? (needed for the dashboard)
- [ ] Save raw responses to `data/samples/`.
- [ ] Write `docs/data-findings.md`: which signals are available, which are not.

**Checkpoint:** probe runs on 5 different long-tail tokens and prints every available input; the dashboard mapping question is answered.

**Claude Code prompt:**
> Scaffold the Tailguard repo per ROADMAP.md. Then write scripts/probe.ts that takes a Solana token mint and prints liquidity, volume and pool age from CoinGecko, mint/freeze authority and top-10 holder share from Solana RPC, and a Jupiter quote for $1,000. Also test whether a wallet's SPL token balances can be mapped to CoinGecko data by mint, and note rate limits. Check current API docs first, keep the API key in .env, save raw responses to data/samples/, and write docs/data-findings.md listing which signals exist for long-tail tokens. Do not invent fields.

## Phase 1: Exit-risk engine (Dec 4-6)

**Goal:** given a token's data and a position size, compute exit cost and a verdict.

- [ ] `core/slippage.ts`: estimated exit cost for size S at current liquidity, and with liquidity reduced 30% and 50%. If only a single liquidity figure exists, use a documented approximation and label it an estimate.
- [ ] `core/maxSafeSize.ts`: largest size within the user's limit (2%, 5%, 10%).
- [ ] `core/flags.ts`: mint authority, freeze authority, top-10 concentration, pool age.
- [ ] `core/verdict.ts`: CLEAR (cost within limit), WARN (above limit), BLOCK (more than 2x limit). Return reasons as plain-language strings with source and timestamp.
- [ ] `core/portfolio.ts`: apply the same functions across a list of holdings (total value, estimated cost to exit everything, count in WARN/BLOCK, riskiest holding).
- [ ] Unit tests for every function, including edge cases (zero liquidity, missing data).
- [ ] `scripts/backtest.ts`: for about 20 tokens (healthy and known rugs), compare predicted exit cost against Jupiter-quoted slippage at several sizes. Output CSV plus a summary (mean and median error, share within tolerance).

**Checkpoint:** backtest summary exists and is honest, whatever it shows. This is the accuracy number for the video and README.

**Claude Code prompt:**
> Implement the core/ risk engine per ROADMAP.md Phase 1 with Vitest tests, including core/portfolio.ts. Inputs are plain objects shaped from data/samples/. Then write scripts/backtest.ts comparing predicted exit slippage to Jupiter quotes for the tokens in backtest/tokens.json at sizes $500, $1k, $2.5k, $5k, $10k. Report error statistics. If the model is weak, say so and propose a better fit rather than tuning to flatter the results.

## Phase 2: Execution guard (Dec 7-8)

**Goal:** a real swap, protected by the risk engine.

- [ ] Wallet connect (Solana wallet adapter).
- [ ] Jupiter quote and swap transaction build; compare quote price impact to the model and flag mismatches.
- [ ] Enforce verdicts before signing: BLOCK disables signing (only "resize to max safe size"), WARN requires an explicit confirm, CLEAR confirms.
- [ ] Execute one real small swap end to end (a few dollars).

**Checkpoint:** one successful swap, one blocked swap. **Screen-record both now** (clean window, dark theme); this footage goes in the demo video.

**Claude Code prompt:**
> Add wallet connection and Jupiter swap to web/ and wire the verdict from core/ into the flow exactly like the swap guard in tailguard-full-demo.html: block prevents signing, warn needs confirmation, resize sets the size to max safe. Verify the Jupiter API against current docs. Never auto-sign; the user always approves in their wallet.

## Phase 3: Check screen (Dec 9-10)

**Goal:** polished main screen a newcomer can read without help.

- [ ] Set up the design system first (see `DESIGN.md`): tokens, Tailwind + shadcn/ui, base components, `/design` gallery route.
- [ ] Navbar and routing (Check, My Wallet, How it works).
- [ ] Token input, position slider, limit selector, verdict card, exit-cost curve (current, -30%, -50%), signals list with source and timestamp.
- [ ] Loading, error and "data unavailable" states. A missing signal shows as unavailable, never as a guess.
- [ ] How it works page.
- [ ] Mobile layout.

**Checkpoint:** a stranger can check a token and understand the verdict in under a minute.

**Claude Code prompt:**
> Build the Check screen, navbar and How it works page in web/ to match tailguard-full-demo.html (layout, states, copy), wired to the real data layer and core engine. Add loading, error and missing-data states. Keep it responsive down to phone width and accessible (labels, contrast, keyboard).

## Phase 4: Wallet dashboard (Dec 10-12)

**Goal:** a reason to come back. Connect a wallet and see the exit cost of everything you hold.

- [ ] Read SPL token balances for the connected wallet (Solana RPC), map to CoinGecko data by mint, value each holding. Limit to the top holdings by value, cache results, respect rate limits.
- [ ] **Overview:** stats, exit cost by holding, "Needs attention" (must have).
- [ ] **Holdings:** table with Check button that opens the Check screen at the actual position size (must have).
- [ ] **History:** save checks and swaps per wallet. Start with local storage; add a database only if time allows (and then require a signed message so one wallet cannot read another's history).
- [ ] **Alerts:** rules evaluated on page load or by polling (no webhooks on the plan). In-app only.
- [ ] **Settings:** default limit and stress scenario, applied across the app.

**Checkpoint:** connect a real wallet with at least 3 long-tail tokens and see correct verdicts, then click through to Check and swap one. **Screen-record the dashboard walkthrough** for the demo video.

**Claude Code prompt:**
> Build the My Wallet dashboard in web/ to match tailguard-full-demo.html: sidebar with Overview, Holdings, Alerts, History, Settings. Read the connected wallet's SPL balances, map them to CoinGecko data by mint, and run core/portfolio.ts over them. Build Overview and Holdings first and get them working end to end before touching the other sections. Cache aggressively and cap the number of tokens priced per load. Show unavailable data as unavailable.

## Phase 5: Ship (Dec 13-14)

- [ ] README: what it does, the user, how CoinGecko data is used, how Solana is used, run instructions that work from a clean clone, demo mode, backtest results, known limits.
- [ ] Clean repo, remove dead code, confirm `.env` and the API key are not in the repo or git history, tag a release.
- [ ] Deploy the web app if possible.
- [ ] Demo video (3 minutes max): follow the "Demo video" section below.
- [ ] Post progress on X, tagging @coingecko_api and @superteam (also post during the build, not only at the end).
- [ ] Submit on Superteam Earn on **Dec 14**: repo link, video, project name, role of the CoinGecko API, how it uses Solana, team X handles.

## Demo video (3 minutes max, aim for 2:45)

The video is one fifth of the score ("design and demo") and is often the only thing a judge watches in full. Plan it, don't improvise it.

**Script and timing**

| Time | Beat | Shows | Criterion it serves |
|---|---|---|---|
| 0:00-0:20 | The problem | A long-tail token that looks fine on price but costs a lot to exit at your size | Usefulness |
| 0:20-0:55 | Check a token | Slider, verdict card, exit-cost curve, -30% / -50% stress cases | Usefulness, design |
| 0:55-1:25 | Data at work | Signals list with sources and timestamps; point out CoinGecko liquidity, volume and pool age driving the numbers, plus Solana RPC checks | CoinGecko data, Solana |
| 1:25-2:05 | Swap guard | Blocked swap, one-tap resize, then a real small swap going through | Execution, Solana |
| 2:05-2:35 | Wallet dashboard | Connect wallet, Overview, Holdings, click through to Check | Usefulness |
| 2:35-2:50 | The proof | The backtest result (predicted vs. actual slippage), stated honestly | Execution |
| 2:50-3:00 | Close | Who it is for, what is next (agent mode), repo link | Usefulness |

**Rules**
- Use real data and a real swap. Remove the "illustrative data" label only once the live build is working.
- Open on the product, not a logo or a slide. The first 10 seconds show the verdict and the curve.
- Say the CoinGecko role out loud at least once (it is a submission field and a judging criterion).
- Show the README run steps for a few seconds at the end.

**Capture plan (do not leave all of it for Dec 13)**
- Dec 8: record the blocked and real swaps (Phase 2 checkpoint).
- Dec 12: record the dashboard walkthrough (Phase 4 checkpoint).
- Dec 13: record the Check screen and signals in the final UI, record the voiceover, edit.
- Dec 14 morning: final watch-through, export, upload, submit.

**Technical checklist**
- [ ] Dark theme, consistent window size, browser chrome and devtools hidden, notifications off.
- [ ] Same sample tokens every take; wallet used for the swap is a small test wallet.
- [ ] Clean audio (voiceover recorded separately if the room is noisy), captions on key numbers.
- [ ] Length under 3:00 including the end card.
- [ ] Upload per the submission instructions (check the Superteam Earn listing for the accepted video host), and confirm the link plays while logged out.
- [ ] Reuse the same accent, type and mark in the thumbnail, README header and X posts.

If the live data or swap breaks late, record the video from demo mode with recorded data and say so on screen. A working, honestly labeled video beats a broken live one.

## Cut order if behind

1. Settings
2. Alerts
3. History
4. WebSocket re-check
5. Blink/Action
6. -30% / -50% stress curves (keep the base curve)

**Never cut:** the backtest, the real swap, and the dashboard's Overview and Holdings.

## After the hackathon: agent mode

Same engine, new surface. An agent that reads a user policy ("max 2% of wallet per token, only pools above X liquidity"), checks every trade through `core/`, and logs each decision with the data that justified it. Build on the CoinGecko MCP server or REST. Not part of the hackathon scope.

## Paste into CLAUDE.md

```
Project: Tailguard, exit-risk checker for long-tail Solana tokens with a wallet dashboard (hackathon, deadline Dec 15 23:59 UTC, submit Dec 14).
Read ROADMAP.md first and work one phase at a time.
Rules: no invented data; every number carries source and timestamp; verify APIs against current docs; drop signals the data cannot support; core/ is pure TS with tests; CoinGecko API key only in .env and only used server-side, never committed.
Reference UI: tailguard-full-demo.html. Follow DESIGN.md for all styling (tokens only, no hard-coded colors).
```