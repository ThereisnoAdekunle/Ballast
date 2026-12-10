# Ballast

An exit-risk checker for long-tail Solana tokens. Pick a token and a position size, and Ballast
tells you what it would cost to get out — now, and after liquidity dries up — before you buy.
Then read the same for every token a wallet holds.

Built for the Superteam × CoinGecko **Long Tail** hackathon, Trading & Financial Markets track.

**Who it is for:** people who trade small-cap Solana tokens, and small treasuries that hold them.
Both face the same question on every position: *if I want out at this size, what does it cost me —
and what does it cost if the pool empties while I am trying?*

## What it does

**Check** — paste a mint, choose a position size and a limit (2% / 5% / 10%).

- **Verdict:** CLEAR, WARN, BLOCK, or UNAVAILABLE — the estimated exit cost against your limit.
- **Exit-cost curve:** the fitted model drawn across sizes, with the limit and your size marked.
- **Stress cases:** the same exit priced against a pool that has lost 30% and 50% of its depth.
- **Signals:** pool liquidity, turnover, pool age, mint and freeze authority, top-10 account
  concentration, price — each with its source and fetch time.
- **Swap guard:** the decision a swap must pass before anything is signed. BLOCK offers a resize
  suggestion; a live Jupiter quote that disagrees with the model forces an explicit confirmation.
- **Sign the swap:** when the guard allows it, connect a Wallet Standard wallet, sign the exact
  Jupiter transaction built for your address, and watch the signature appear with a Solscan link.
  The guard re-checks that transaction's own quote before the wallet is asked to sign.

**My Wallet** — paste a Solana address. Every SPL token, what each is worth, what exiting it would
cost, the largest position that still clears your limit, and which holdings need attention first
(ordered by dollars at risk, not portfolio weight). Total value sums priced holdings of $1 and
above. Per holding, Ballast replays the wallet's token-account history to derive cost basis from
real buys — no manual entry — then shows net P&L if sold now, after exit cost, labelled as an
onchain estimate, with a downloadable PnL card.

**Settings** — default limit and stress scenario, kept in the browser only.

**Design gallery** — `#/design` renders every component in every state, in both themes.

## How CoinGecko data is used

CoinGecko is the depth side of every number. From the onchain token snapshot
(`/onchain/networks/solana/tokens/{mint}` and its pools) Ballast reads the primary pool's reserve
in USD, 24h volume, pool creation time, and how many pools the token trades in. Those feed the
snapshot the engine models against.

- `liquidityUsd` is the denominator of the exit model: `cost = coefficient × (size / liquidity) ^ exponent`.
- `volume24hUsd` and `poolAgeDays` become turnover and age signals.
- When CoinGecko has no pool with USD reserves, the check returns UNAVAILABLE. It does not
  substitute another vendor's number.

All CoinGecko calls happen server-side (`api/`, `scripts/`). The key is read from `.env` only; nothing
`VITE_`-prefixed holds it, so it never reaches the browser bundle.

## Solana integration

- **Solana RPC:** the parsed mint account — decimals, supply, mint authority and freeze authority.
- **Jupiter V2:** live `/order` quotes, token → USDC, so the model can be compared with a real route
  and the guard can reject a swap the quote prices worse than the limit. `/api/swap/prepare` asks
  for the same order with `taker` set to the connected wallet, which is what makes Jupiter return a
  transaction; `/api/swap/execute` forwards the already-signed bytes and is never retried.
- **Wallet:** `getTokenAccountsByOwner` for SPL balances, priced per mint. For signing, the browser
  discovers Wallet Standard wallets and asks them to sign serialized transaction bytes; Ballast
  has no key material and no wallet SDK.

## The model and the proof

`cost = coefficient × (size / liquidity) ^ exponent`. Two parameters, fitted from real Jupiter
quotes (`npm run calibrate`), not guessed.

The shipped fit (`data/model.json`, fitted 2026-12-04): `0.0379 × (size / liquidity) ^ 0.4781`,
from 15 quotes across 3 tokens (median abs error 0.17 pts). The engine refuses to return a
verdict until a fitted model exists — no model, no guess.

The backtest (`npm run backtest`) holds out alternate sizes, refits on the rest, and predicts the
held-out points. Latest measured run 2026-12-10 (smoke ladder, sizes $500–$10,000), as recorded
in [backtest/report.json](backtest/report.json) — every number below is from points the fit
never saw:

| Predictor | Held-out points | MAE (pts) | Median abs error | Within ±25% | Verdict agreement |
| --- | --- | --- | --- | --- | --- |
| Per-token fit | 6 | 0.02 | 0.01 | 100% | 100% |
| Global fit | 9 | 0.16 | 0.11 | 89% | 100% |
| Shipped model | 9 | 0.19 | 0.11 | 78% | 100% |

The verdict held on every held-out point, which is the claim the product actually makes —
CLEAR vs WARN vs BLOCK, given a limit.

Cost compares a Jupiter route price with CoinGecko's pool price, so it includes any spread between
the two sources. That is intentional: it is the cost a seller would actually feel.

## Run it

Requires Node 20+ (built and tested on Node 24).

```bash
npm install
cp .env.example .env # add COINGECKO_API_KEY; JUPITER_API_KEY optional
npm run calibrate # writes data/model.json (already committed for the demo)
npm run dev # API on :8787, web on :5173
```

Open http://localhost:5173.

Without `COINGECKO_API_KEY` the API starts in **demo mode**: it serves the recorded snapshots in
`data/samples/` and labels every result with its recording time. Every screen works from those
samples.

Production build:

```bash
npm run build # type-check + vite build into dist/
npm start # Express serves dist/ and the API on :8787
```

### Demo mode on purpose

```bash
TAILGUARD_DEMO=1 npm run dev
```

Record fresh samples from live APIs:

```bash
npm run probe -- <mint> <mint> --save # writes data/samples/ + manifest.json
```

Each sample is a real response, stored with `recordedAt` and a note. Nothing in `data/samples/` is
synthesised, and demo mode never requests a live Jupiter quote or builds a swap for signing.

## Scripts

| Command | What it does |
| --- | --- |
| `npm run dev` | API and web together |
| `npm run dev:api` | API only, watching |
| `npm run probe -- <mints…>` | Print every input, with source and timestamp |
| `npm run probe -- --smoke` | The same for four well-known tokens |
| `npm run probe -- <mints…> --save` | Record them as demo samples |
| `npm run calibrate` | Fit the exit model from live quotes → `data/model.json` |
| `npm run backtest` | Held-out check → `backtest/report.json`, `backtest/quotes.csv` |
| `npm test` | Unit tests (pure `core/` logic) |
| `npm run typecheck` | `tsc --noEmit` |
| `npm run build` | Type-check and build the web app |

## Rules the code enforces

1. **No invented values.** Every external number is a `Sourced<T>`: value, source, fetch time.
   Missing is `null`, never `0`. An endpoint without the data loses the signal; nothing is patched
   from another vendor.
2. **The CoinGecko key stays server-side.** It lives in `.env`, never in the client bundle.
3. **Core logic is pure.** `core/` takes plain data and returns plain data, with tests. The UI, the
   API and the backtest all run the same engine.
4. **The guard cannot sign.** `/api/swap/guard` requests Jupiter's `/order` without a `taker`, so
   it never receives a signable transaction. A separate route builds one only for an address the
   browser supplies, and only after the guard allows the swap; the wallet, not the server, signs.
5. **Estimates are labelled as estimates.** The model is a fit with its error reported, and the
   holder-concentration signal is labelled "concentration of accounts, not beneficial owners".

## Upgrades shipped

- **Onchain cost basis + P&L** — wallet history replay prices real buys per holding; net P&L after
  exit cost, labelled as an estimate, with a downloadable PnL card. Manual entry still works.
- **Swap guard + sign flow** — live Jupiter quote must agree with the model before a Wallet
  Standard wallet is asked to sign the exact transaction built for that address.
- **Measured proof** — held-out backtest run 2026-12-10: shipped model MAE 0.19 pts, verdict
  agreement 100% (table above).
- **Premium dark UI** — DESIGN.md-aligned tokens (teal `#2dd4bf` accent, CLEAR/WARN/BLOCK status
  colors), restrained 150–250ms opacity/transform motion, reduced-motion support throughout.
- **Entry experience** — the 90-second product explainer opens the site as a skippable gate
  (Skip intro, or it hands off when the tour ends), followed by the Waterline preloader (≤3s),
  then the product. `?record=1` captures and reduced-motion visits go straight to the preloader.

## Layout

```
core/ pure types, exit model, engine, portfolio, swap guard (+ tests)
data/ CoinGecko, Solana RPC and Jupiter clients; normalization; samples
api/ Express proxy and static host
web/ Vite + React app (entry explainer gate, preloader, Check, My Wallet, How it works, Design)
scripts/ probe, calibrate, backtest
```

Design notes live in [DESIGN.md](DESIGN.md); the plan and cut-lines live in [ROADMAP.md](ROADMAP.md);
what the APIs actually return is in [docs/data-findings.md](docs/data-findings.md).

Not financial advice.
