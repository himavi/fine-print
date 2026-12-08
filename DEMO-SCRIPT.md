# Fine Print: 3-minute demo script

Target length 2:45 to 3:00. Record the live Vercel site at 1440 px wide, browser zoom 110%, one tab, notifications off.
Before recording, open every page below once so CoinGecko responses are cached and nothing loads slowly on camera.
Never show `.env.local`, the Vercel environment screen or any API key.

Numbers change with every snapshot. Read them off the screen; the bracketed parts below say which number to read.

Pages to have ready, in order:

1. `/` (census)
2. The token named in the red "Widest gap" box under the headline (it is also the top row of "Volume without depth"; on the
   8 Dec 10:29 UTC snapshot that was QRL, `/token/3x1ydqRnN2Ca2DNTpDNzLqNzf169N47n6BrskmvDqCBs`)
3. A tokenized stock from "Tokens that keep the strongest powers" (8 Dec: TSLAx,
   `/token/XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB`)
4. `/wallet` with Phantom installed, or `/wallet?address=<any public wallet>`
5. `/embed/XsDoVfqeBukxuZHWhdvWHBhgEHjGNst4MLodqsJHzoB`
6. Optional: a token with a reversed name from the census note about right-to-left overrides (8 Dec: "NET Dollar",
   `/token/HkNhS4H4WT5PGG1KSgkeHuX19B311CUFqyjsXXantCYD`)

Opening hook (stronger, from the data; read the numbers off the red box, they change with each snapshot):
"A Solana token called QRL traded twenty-eight million dollars in one day, through a pool holding less than one cent. It had
22 holders. Fine Print found 111 tokens like it in one census." Then go straight into the 0:00 line below.

| Time | Screen | Narration |
| --- | --- | --- |
| 0:00 to 0:15 | Home page, headline and the red "Widest gap" box in view | [Hook above, then:] "Long-tail Solana tokens look alike on a chart. The fine print is where they differ: how much money is really behind the volume, and who can still change the rules. Fine Print reads that fine print, with CoinGecko's onchain data checked against the Solana chain." |
| 0:15 to 0:45 | Hold on the headline and the "Widest gap" box, then the census chart. Hover a dot pinned at "$10 or less" and a red dot | "This census samples the busiest pools on twelve Solana venues through the CoinGecko API. [Read the headline.] Each dot is a token, placed by the liquidity of its most liquid pool. Look at the left edge: whole rows of the busiest tokens on [read the rows with a red '$N at $10 or less' label] have almost nothing in the pool. Red dots are tokens where someone can still mint, freeze, pause or move holders' tokens; we read that from each mint account on Solana." |
| 0:45 to 1:10 | Scroll to "Volume without depth" | "Here are the worst gaps. [Read the top row: ticker, 24h volume, liquidity, holders, creator share.] The last column matters too: [read how many mints share that ticker]. On Solana a ticker is not an identity; the mint address is." |
| 1:10 to 1:30 | "The powers people keep" bars and the figure boxes | "Powers are rarer, and context matters. Every tokenized stock keeps them, because issuers must be able to freeze and claw back; among other tokens it's [read 'Other tokens that keep one']. And the median $1,000 sell loses [read the figure] to price impact in the token's best pool." |
| 1:30 to 1:45 | "What the numbers say" | "This reading is written by the census code from the snapshot's numbers, so it changes with every snapshot. Today it also caught [read the FluxBeam template sentence, or the right-to-left override sentence: tokens whose names are stored backwards so 'TEN' shows as 'NET']." |
| 1:45 to 2:05 | Scroll to "Launch cohorts", wait for the table | "Launch cohorts are batches of brand-new pools we captured the moment they appeared and committed to the repo with a timestamp. Each visit re-checks every token against CoinGecko. [Read the oldest row:] of [N] tokens launched [age] ago, [alive] are still alive and [graduated] graduated. Measured, never back-filled." |
| 2:05 to 2:30 | Click "Read its fine print live" in the red box (page 2). Scroll the clauses | "Every token gets a report in clauses, each with its source, read live. Mint and freeze are revoked here, so the code is clean, but look further down: [read the 'Who holds it?' clause: the creator wallet is the largest holder], [read the liquidity clause], [read the buyers and sellers line]. That's the fine print a price chart hides." |
| 2:30 to 2:40 | Open page 3 (the tokenized stock) | "A tokenized stock is the opposite: deep liquidity, but the issuer can mint, freeze, pause and move tokens out of your wallet, read straight from its Token-2022 extensions." |
| 2:40 to 2:52 | `/wallet`: connect Phantom or load the address link | "Point it at a wallet. It only reads the public address; nothing is signed. Every token you hold, priced by CoinGecko, with the powers its issuer keeps over you." |
| 2:52 to 3:00 | The embed card | "Writers can embed any report as a live card, or pull it as JSON. Fine Print: CoinGecko data, checked against Solana. Not advice, just the fine print." |

Tips

- If a page shows "CoinGecko did not answer", reload once; caching covers the next load.
- Keep the cursor still while you read numbers; move it only to point.
- If you are over 3:00, cut the wallet segment to one sentence first.
- The red box and page 2 show numbers from two different moments: the box is the dated snapshot, the token page is live. Say
  "at the snapshot" for the box and "right now" for the token page.
