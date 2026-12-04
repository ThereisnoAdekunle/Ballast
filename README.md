# Tailguard

An exit-risk checker for long-tail Solana tokens. Pick a token and a position size, and Tailguard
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
(ordered by dollars at risk, not portfolio weight).

**Settings** — default limit and stress scenario, kept in the browser only.

**Design gallery** — `#/design` renders every component in every state, in both themes.

## How CoinGecko data is used

CoinGecko is the depth side of every number. From the onchain token snapshot
(`/onchain/networks/solana/tokens/{mint}` and its pools) Tailguard reads the primary pool's reserve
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
  discovers Wallet Standard wallets and asks them to sign serialized transaction bytes; Tailguard
  has no key material and no wallet SDK.

## The model and the proof

`cost = coefficient × (size / liquidity) ^ exponent`. Two parameters, fitted from real Jupiter
quotes (`npm run calibrate`), not guessed.

The shipped fit at submission time: `0.2117 × (size / liquidity) ^ 0.9453`, from 15 quotes across
3 tokens.

The backtest (`npm run backtest`) holds out alternate sizes, refits on the rest, and predicts the
held-out points. Results as recorded in [backtest/report.json](backtest/report.json) — every number
below is from points the fit never saw:

| Predictor | Held-out points | MAE (pts) | Median abs error | Within ±25% | Verdict agreement |
| --- | --- | --- | --- | --- | --- |
| Per-token fit | 3 | 0.01 | 0.01 | 100% | 100% |
| Global fit | 9 | 0.13 | 0.06 | 78% | 100% |
| Shipped model | 9 | 0.20 | 0.07 | 78% | 100% |

This is a small sample (3 liquid tokens, 5 sizes each) and stays that way in the README. The
shipped model is weakest on the thinnest pool in the sample (Bonk: MAE 0.32 pts held out). The
verdict held on every held-out point, which is the claim the product actually makes — CLEAR vs
WARN vs BLOCK, given a limit.

Cost compares a Jupiter route price with CoinGecko's pool price, so it includes any spread between
the two sources. That is intentional: it is the cost a seller would actually feel.

## Run it

Requires Node 20+ (built and tested on Node 24).

```bash
npm install
cp .env.example .env     # add COINGECKO_API_KEY; JUPITER_API_KEY optional
npm run calibrate        # writes data/model.json (already committed for the demo)
npm run dev              # API on :8787, web on :5173
```

Open http://localhost:5173.

Without `COINGECKO_API_KEY` the API starts in **demo mode**: it serves the recorded snapshots in
`data/samples/` and labels every result with its recording time. Every screen works from those
samples; the wallet dashboard refuses, because there are no recorded wallets and Tailguard will
not invent one.

Production build:

```bash
npm run build   # type-check + vite build into dist/
npm start       # Express serves dist/ and the API on :8787
```

### Demo mode on purpose

```bash
TAILGUARD_DEMO=1 npm run dev
```

Record fresh samples from live APIs:

```bash
npm run probe -- <mint> <mint> --save   # writes data/samples/ + manifest.json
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

## Known limits

- **The signing path has not been sent from a funded wallet.** The build and the guard re-check were
  exercised against live Jupiter, and an invalid signed transaction was correctly rejected, but no
  end-to-end mainnet swap was submitted while writing this. The browser needs a Wallet Standard
  wallet that supports `solana:signTransaction` on mainnet. The page shows the signature but does
  not poll for finality; use the Solscan link.
- **The calibration sample is small and liquid.** The smoke tokens (BONK, WIF, POPCAT) are not
  long-tail; they are the plumbing check. Fitting on genuinely thin tokens is the next step, and
  the model's weakest point is reported above rather than smoothed away.
- **Top-10 holder share is often unavailable.** The public Solana RPC does not return holder
  sweeps here; the signal shows Unavailable with a note instead of a fabricated number.
- **The wallet reads at most 40 tokens per request**, the 40 largest by value, and says how many it
  skipped. Native SOL is not counted, so the total is a floor.
- **The engine tests two stress drops** (30%, 50%). Custom drops are not exposed.
- **Public RPC is rate-limited.** Use a free Helius/QuickNode endpoint in `SOLANA_RPC_URL` for the
  demo.

## Layout

```
core/      pure types, exit model, engine, portfolio, swap guard (+ tests)
data/      CoinGecko, Solana RPC and Jupiter clients; normalization; samples
api/       Express proxy and static host
web/       Vite + React app (Check, My Wallet, How it works, Design)
scripts/   probe, calibrate, backtest
```

Design notes live in [DESIGN.md](DESIGN.md); the plan and cut-lines live in [ROADMAP.md](ROADMAP.md);
what the APIs actually return is in [docs/data-findings.md](docs/data-findings.md).

Not financial advice.