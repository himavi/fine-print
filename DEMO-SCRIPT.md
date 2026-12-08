# Fine Print: 3-minute demo script

Target length 2:45 to 3:00. Record the live Vercel site at 1440 px wide, browser zoom 110%, one tab, notifications off.
Before recording: open each page once so CoinGecko responses are cached and nothing loads slowly on camera.
Do not show the `.env.local` file, the Vercel env screen or any API key.

Pages to have ready in this order (all on the live site):

1. `/` (census)
2. A red dot from the census chart that keeps strong powers (pick one from "Tokens that keep the strongest powers"; a
   tokenized stock and a plain memecoin with a live mint authority make two good contrasts)
3. `/token/JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN` as the calm "all clear on powers" contrast
4. `/wallet` with Phantom installed (or a public wallet address copied to paste)
5. `/embed/<mint>` of the token from step 2

| Time | Screen | Narration |
| --- | --- | --- |
| 0:00 to 0:15 | Home page, headline in view | "A token's chart tells you its price. Its mint account tells you who is still in charge of it. Fine Print reads that fine print for the Solana long tail, using CoinGecko's onchain data and the Solana chain itself." |
| 0:15 to 0:45 | Scroll to the census chart. Hover two or three dots so the tooltip shows | "Every dot is an actively traded long-tail Solana token, sampled from the busiest pools on twelve venues through the CoinGecko API, placed by how deep its best pool is. Red means someone can still mint more, freeze accounts, pause transfers, run a transfer hook or move tokens out of holders' wallets. We read that from each mint account on Solana, not from a label." Read the headline number aloud from the screen. |
| 0:45 to 1:10 | "The powers people keep" bars and the five figure boxes | "The most common power is [read the top bar]. The interesting split is this one: tokenized stocks carry these powers by design, because issuers have to be able to freeze and claw back. Strip those out and [read the 'Everything else' figure] of the rest still keep a power. And the median $1,000 sell loses [read the figure] to price impact." |
| 1:10 to 1:25 | "What the numbers say" paragraphs | "This text is written by the census code from the snapshot's numbers, so it updates with every new snapshot. Here it flags volume that is many times larger than the pool behind it, and tokens where CoinGecko's flag and the chain disagree." |
| 1:25 to 1:50 | Scroll to "Launch cohorts", wait for the table | "Down here are launch cohorts: batches of brand-new Solana pools we captured the moment they appeared. The page re-checks every one of those tokens against CoinGecko right now. [Read the oldest row:] of [N] tokens launched [age] ago, [alive] still have a thousand dollars of liquidity and volume. Every snapshot is committed to the repo with its timestamp, so these are measured, not estimated." |
| 1:50 to 2:25 | Click the red token from step 2. Scroll the clauses slowly; open one "Details" | "Each token gets a report written like a contract's fine print. Can more be minted? Can my tokens be frozen? What else can the issuer do? Each clause says where its answer came from: Solana RPC, CoinGecko API, or both. Here [read a red clause]. Exit depth uses the pool reserves from CoinGecko to estimate what a $100, $1,000 and $10,000 sell would lose. [If the Analyst key is live:] the top-holder table comes from CoinGecko, and we read each holder's owner program on chain to separate pools and escrows from real wallets." |
| 2:25 to 2:35 | Switch to the JUP page | "Compare a token where mint and freeze are revoked: the same clauses, stamped clear." |
| 2:35 to 2:50 | `/wallet`, click Connect Phantom (or paste an address), show the table | "You can point it at your own wallet. It only reads your public address; nothing is signed. It lists every token you hold, priced by CoinGecko, and the powers each issuer still has over it." |
| 2:50 to 3:00 | Back on a token page, show "Put this on your page", then open the embed preview | "Writers can drop a live card into a newsletter, and the same data is available as JSON. Fine Print: CoinGecko onchain data, checked against Solana. Not investment advice, just the fine print." |

Tips

- Speak the numbers you see on screen; they change with each snapshot, so don't read them from this script.
- If a page shows "CoinGecko did not answer", reload once; it means the rate limit was hit and caching will cover the next load.
- Keep the cursor still while narrating figures; move it only to point.
