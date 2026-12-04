# Data findings — Phase 0

Last verified: 2026-12-02. This file records what the APIs actually return and what is still
unconfirmed. Nothing here is inferred from a blog post when a response or the current reference
could be checked.

Legend:
- **Verified (docs)** — read in the vendor's current reference.
- **Verified (response)** — seen in a live response during the probe.
- **Open** — not yet confirmed; the code must not depend on it.

## CoinGecko (onchain / GeckoTerminal)

**Verified (docs).** Plan root and auth header differ:

| Plan | Root | Header |
| --- | --- | --- |
| Demo | `https://api.coingecko.com/api/v3` | `x-cg-demo-api-key` |
| Pro / Analyst and above | `https://pro-api.coingecko.com/api/v3` | `x-cg-pro-api-key` |

**Verified (docs).** One token call covers the Check screen:

```
GET /onchain/networks/{network}/tokens/{address}?include=top_pools&include_composition=true
```

`data.attributes` carries `address`, `name`, `symbol`, `decimals`, `coingecko_coin_id`,
`price_usd`, `total_supply`, `total_reserve_in_usd`, `market_cap_usd`, `volume_usd.h24`.
`included[]` carries pools with `address`, `pool_created_at`, `base_token_price_usd`,
`quote_token_price_usd`, `reserve_in_usd`, `volume_usd.h24`, and relationships to
`base_token`, `quote_token` and `dex`.

**Verified (docs).** Batch lookup for the wallet dashboard:

```
GET /onchain/networks/{network}/tokens/multi/{address1,address2,...}
```

The wallet's balances come from Solana RPC; this endpoint answers "what is this mint?" in
batches. Chunk to 30 addresses so a URL stays short and a single failure is cheap.

**Verified (docs).** `GET /onchain/networks/{network}/tokens/{address}/top_holders?holders=N`
requires an Analyst plan or above. It is **not** substituted by another vendor. On lower plans
the holder signal is `UNAVAILABLE` and the UI says so; the Solana RPC fallback below is labelled
as a different methodology.

**Verified (docs).** Demo plan is limited to 100 calls/minute. Paid-plan limits are not
published on the page that was reachable, so the code caches aggressively rather than assuming
a ceiling. **Open:** confirm the Analyst calls/minute ceiling from the dashboard.

**Open:** whether a Demo key can call the onchain endpoints at all. The docs list them under
the same API, but the demo tier is restricted; the Phase 0 probe answers this for our key.

## Solana RPC

**Verified (docs).** `getAccountInfo` with `{ encoding: 'jsonParsed' }` on a mint returns
`value.data.parsed.info` with `mintAuthority`, `freezeAuthority`, `supply`, `decimals`.
A revoked authority is `null` — which is good news, not missing data, and the UI must say
"revoked" rather than "unavailable".

**Verified (docs).** `getTokenLargestAccounts` returns the **20 largest token accounts**, not
owners. Pool vaults and exchange custody appear in the list. We therefore call the derived
number "top 10 token accounts" and show a methodology note; we never call it holder
concentration of beneficial owners.

**Verified (docs).** `getTokenAccountsByOwner` must be called once per token program:
`TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA` (SPL Token) and
`TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb` (Token-2022). Both calls run in parallel and the
balances are merged by mint, because a wallet can hold two accounts for the same mint.

**Open:** whether the public `api.mainnet-beta.solana.com` endpoint tolerates a demo's read
volume. If it rate-limits during judging, `SOLANA_RPC_URL` points at a Helius/QuickNode endpoint
with no code change.

## Jupiter

**Verified (docs).** V2 base is `https://api.jup.ag/swap/v2`:
- `GET /order` returns a quote, and a transaction when `taker` is supplied.
- `POST /execute` submits a signed transaction.
- `GET /build` builds without a quote step.
- Auth is the `x-api-key` header. Keyless access is about 0.5 requests/second; the free key is
  about 1 request/second.

**Open:** the exact name and presence of the price-impact field in V2 `order` responses. The
quote therefore computes exit cost from `outAmount` versus spot USD, and the probe prints the
raw `priceImpactPct` when present as evidence. This is more defensible than trusting a field
that may not exist.

**Open:** whether keyless `/order` remains available at judging time. If it disappears the
quote signal becomes `UNAVAILABLE`; the rest of the verdict still works from CoinGecko data.

## Consequences for the build

1. A single Check needs one CoinGecko token call, two Solana RPC calls for the mint and largest
   accounts, and one Jupiter quote. The wallet dashboard needs two RPC calls plus one CoinGecko
   batch call per 30 holdings.
2. Every source is cached (60s for the token, 30s for wallet balances, quotes uncached) so
   repeated checks do not burn the rate limit.
3. Missing values stay `null` and carry a reason. The engine returns `UNAVAILABLE` rather than a
   number it cannot defend.
