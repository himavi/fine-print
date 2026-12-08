# Fine Print

**The Solana long tail, read clause by clause.** Which busy long-tail tokens trade far more than their pools could ever
absorb, who can still mint, freeze, pause or move holders' tokens, who holds them, and how many new launches are still alive
days later. CoinGecko onchain data, checked against the Solana chain.

- Live app: https://fine-print-five.vercel.app
- Demo video (3 min): `<add the YouTube or Loom link>`
- Track: Long Tail, Analytics, Data & Media with CoinGecko Data

## What it is for

Price charts do not show the clauses that matter most in a long-tail token: whether one address can still print more of it,
freeze your account, pause every transfer, attach a transfer hook that blocks sells, or pull tokens straight out of your
wallet with a Token-2022 permanent delegate. Those powers live in the mint account on Solana. Fine Print reads them for
every token it looks at and puts them next to CoinGecko's market, pool and holder data, so a reader can see in one place what
a token's code allows and what its market can absorb.

It has four parts:

1. **Census** (home page). A dated sample of actively traded long-tail Solana tokens: the busiest pools on 12 venues by 24h
   volume, deduplicated, with SOL, stablecoins, liquid-staked SOL, wrapped majors and anything with FDV of $1B or more taken
   out. Each token is placed on a log chart by the liquidity of its most liquid pool and stamped red if anyone keeps a power
   over holders. Below it: tokens whose volume dwarfs their liquidity (with holders, creator share and ticker clones), how
   often each power appears, tokenized stocks (which keep powers by design) against the rest, holder concentration, exit
   depth, venues, and a short reading written by the census code from the numbers, including template-like groups of tokens
   with matching numbers.
2. **Launch cohorts.** Batches of brand-new Solana pools captured the moment they appeared and committed to the repo. The page
   re-checks every token in each batch against CoinGecko when it loads: still alive (at least $1,000 liquidity and $1,000 24h
   volume), liquid but quiet, graduated from its launchpad. Cohorts get older every day, so the survival numbers are
   measured, never back-filled.
3. **Token report** (`/token/<mint>`). Up to nine clauses with a stamp each (Clear, Read this, Unknown) and the source of every
   answer: a hidden right-to-left override in the ticker (which makes wallets show "TEN" as "NET"), mint and freeze authority
   (chain, cross-checked with CoinGecko's flag), Token-2022 powers, holder concentration, the creator wallet's live balance,
   exit depth with price-impact estimates for $100, $1,000 and $10,000 sells, trading activity and CoinGecko's GT score. Plus
   pools, a 7-day hourly chart and, with an Analyst key, the top 20 holders sorted into wallets and program accounts (pools,
   bonding curves, escrows). A plain or missing account is classed as a wallet if its address lies on the ed25519 curve and
   as program-derived (a pool or vault authority) otherwise.
4. **Wallet check** (`/wallet`) and **embeds**. Connect Phantom, Solflare or Backpack (read-only, nothing is signed) or paste
   any address to see which of your tokens give an issuer a power over you. Any token report can be embedded in a newsletter
   or blog as a live card (`/embed/<mint>`) or fetched as JSON (`/api/report/<mint>`).

Fine Print describes what a token's code and market allow. It does not rate tokens as good or bad and it is not trading or
investment advice.

## What the first snapshot found (8 Dec 2026, 00:40 UTC)

From the committed snapshot `data/snapshots/2026-12-08T00-40-13Z.json` (195 tokens, keyless run; each token's most liquid
pool and 24h volume re-read at 00:56 UTC). Later snapshots replace these numbers on the site.

- **Volume without depth.** 50 of 195 busy long-tail tokens traded more than 50 times the liquidity of their most liquid pool
  in 24 hours, $414M of reported volume in all. All 20 of PumpSwap's busiest tokens by volume did. One of them, a token
  named QRL (Quantum Resistant Ledger), showed $32M of volume on a pool holding $5.71, with 28 holders and its creator
  wallet holding 83% of supply; its token page at 00:51 UTC showed 2,029 buyers against 20 sellers.
- **Tickers are not identities.** 18 tickers belonged to more than one mint in the sample, led by six different QRL tokens.
- **Templates.** All 20 of FluxBeam's busiest tokens had near-identical pool liquidity and about $5.6k of daily volume each,
  under names like ADA, MONERO and BCH.
- **Powers.** 16 tokens still let one address mint, freeze, pause, tax or move holders' tokens. All 4 tokenized stocks
  (by CoinGecko category) do by design, against 8.8% of the other 136 tokens with category data.
- **Depth.** In the median token's most liquid pool, a $1,000 sell would lose about 38% to price impact
  (constant-product estimate).

## Screenshots

| Census | Token report |
| --- | --- |
| ![Census home page](docs/census.png) | ![Token report](docs/token.png) |

| Launch cohorts re-checked live | Wallet check |
| --- | --- |
| ![Launch cohorts](docs/cohorts.png) | ![Wallet check](docs/wallet.png) |

## How CoinGecko API is used

CoinGecko data drives every page. All calls run server-side (Next.js route handlers and server components) with fetch-level
caching (5 to 60 minutes), so the key never reaches the browser. Base URL depends on the key in `.env.local`:
`pro-api.coingecko.com/api/v3/onchain` with the hackathon Analyst key, `api.coingecko.com/api/v3/onchain` with a Demo key,
or CoinGecko's keyless onchain API (`api.geckoterminal.com/api/v2`, same paths and shapes) with no key.

| Endpoint | Used for |
| --- | --- |
| `/networks/solana/dexes/{dex}/pools?sort=h24_volume_usd_desc` | Census sample: the busiest pools on 12 Solana venues |
| `/networks/solana/new_pools` | Launch cohorts: the newest Solana pools at snapshot time |
| `/networks/solana/tokens/{mint}/info` | Holder count and distribution, CoinGecko's mint/freeze flags, GT score, creator wallet and holding, categories (to separate tokenized stocks) |
| `/networks/solana/tokens/multi/{mints}?include=top_pools` | Each census token's most liquid pool and 24h volume across pools; live cohort re-check (liquidity, volume, launchpad graduation); wallet pricing |
| `/networks/solana/tokens/{mint}/pools` | Token report: every pool, liquidity, volume, buyers and sellers, locked liquidity, launchpad progress, exit-depth estimate |
| `/networks/solana/pools/{pool}/ohlcv/hour` | 7-day hourly chart of the deepest pool, priced in the queried token |
| `/networks/solana/tokens/{mint}/top_holders` | Analyst plan: top 20 holders, then classified on chain into wallets and program accounts |

Attribution: every panel that shows CoinGecko data carries a "Powered by CoinGecko API" link next to it, following the
[attribution guide](https://brand.coingecko.com/resources/attribution-guide). Panels built from chain reads say "Solana RPC"
instead, so data is never attributed to the wrong source.

## How Solana is used

Solana onchain data is the other half of every page, read directly from mainnet over JSON-RPC (no SDK, no indexer):

- `getMultipleAccounts` (jsonParsed) on each mint account, 100 at a time: mint authority, freeze authority, token program
  and every Token-2022 extension. Fine Print decodes permanent delegate, transfer hook (and whether a hook program is set),
  pausable, default-frozen accounts, transfer fees, non-transferable, mint close authority, confidential transfers, scaled
  UI amounts and mutable on-mint metadata, and explains each in plain English.
- `getTokenAccountsByOwner` for the creator wallet's live balance of the token, shown next to CoinGecko's last figure, and for
  the wallet check (both token programs).
- Wallet connection through the injected Phantom, Solflare or Backpack provider. Only the public key is read; the app never
  asks for a signature.
- `getMultipleAccounts` on each top holder (Analyst key) to read its owner program, so pools, bonding curves and escrows are
  separated from real wallets before concentration is computed.
- Where CoinGecko's mint or freeze flag and the chain disagree, the report shows both and treats the chain read as current.

## Run it locally

Requirements: Node.js 24 or newer (the scripts run TypeScript directly with Node's built-in type stripping and use
`--env-file-if-exists`).

```bash
git clone https://github.com/himavi/fine-print.git
cd fine-print
npm install
cp .env.example .env.local   # optional: add a CoinGecko key, see below
npm run check                # proves CoinGecko and Solana RPC both answer
npm run dev                  # http://localhost:3010
```

`.env.example`:

```
COINGECKO_API_KEY=          # hackathon Analyst key (plan pro) or a Demo key (plan demo); empty = keyless
COINGECKO_API_PLAN=pro      # pro or demo
SOLANA_RPC_URL=https://api.mainnet-beta.solana.com
```

It runs with no key at all. Keyless, CoinGecko allows only a few calls a minute, so the first load of a token page can take
20 to 30 seconds and the top-holders table is hidden. With the Analyst key everything is fast and complete.

### Taking a census snapshot

```bash
npm run snapshot                   # launch cohort + active long tail (about 1 minute with a key, about 20 keyless)
npm run snapshot -- --launches-only
```

Each run writes `data/snapshots/<timestamp>.json` and regenerates `lib/snapshots.generated.ts`. The home page shows the latest
census; every launch cohort ever captured is re-checked live. `.github/workflows/snapshot.yml` takes one a day once the
`COINGECKO_API_KEY` repository secret is set.

### Production build

```bash
npm run build && npm start
```

Deploys to Vercel as a standard Next.js app; set `COINGECKO_API_KEY` and `COINGECKO_API_PLAN` as server environment variables.

## Accuracy notes

- Every number on the site comes either from a live call or from a committed snapshot with its timestamp. Nothing is
  estimated except where the page says so.
- Exit depth uses a constant-product estimate: selling `s` dollars into a pool holding reserve `R` (half on each side) loses
  about `s / (R/2 + s)`. Fees are excluded and concentrated-liquidity pools can differ near the price; the page says this
  wherever the estimate is shown.
- CoinGecko's holder distribution counts every address, including pools and exchanges. The page says so, and with the
  Analyst key it separates program accounts from wallets.
- "Tokenized asset" uses CoinGecko's category names (stocks, ETFs, RWA, commodities, treasuries).

## Built during the hackathon

New project, started on 8 Dec 2026 for Long Tail. No earlier code.

## Project layout

```
app/(site)/page.tsx           census + launch cohorts
app/(site)/token/[mint]       token report
app/(site)/wallet             wallet check
app/embed/[mint]              iframe card
app/api/*                     report JSON, cohort re-check, wallet check
lib/cg.ts                     CoinGecko onchain client (pro / demo / keyless)
lib/solana.ts                 Solana JSON-RPC, mint and Token-2022 decoding
lib/report.ts                 token clauses
lib/census.ts, lib/cohort.ts  census aggregation, live cohort re-check
scripts/snapshot.ts           census snapshot
scripts/check.ts              smoke test
data/snapshots/               committed, timestamped snapshots
```
