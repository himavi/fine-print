import Link from "next/link";
import { latestCensus, cohortSnapshots } from "@/lib/snapshots";
import { census, holderPowers, holdersValid, POWER_LABELS, isRwa, liq, tickerKey, vol24 } from "@/lib/census";
import { ago, dexName, usd, utc, share, sym } from "@/lib/format";
import { StripChart } from "@/components/StripChart";
import { CohortLive } from "@/components/CohortLive";
import { TokenLookup } from "@/components/TokenLookup";
import { ShareLinks } from "@/components/ShareLinks";
import { SITE_URL } from "@/lib/share";

const CG = "https://www.coingecko.com/en/api?utm_source=fine-print&utm_medium=referral";

export default function Home() {
  const snap = latestCensus();
  const c = snap ? census(snap) : null;
  const cohorts = cohortSnapshots();
  // The widest volume-to-liquidity gap in the census, shown under the headline as a concrete case.
  const worst = c?.thinVolume[0] ?? null;
  // Snapshot numbers, so the post links the census page (which shows the same snapshot) and dates the claim.
  let worstPost = "";
  if (snap && c && worst) {
    const dev = worst.devPct != null && worst.devPct >= 5 ? `, its creator wallet holding ${worst.devPct.toFixed(0)}% of supply` : "";
    const first = `Fine Print census, ${utc(snap.takenAt)}: ${sym(worst.symbol, worst.mint.slice(0, 6))} traded ${usd(vol24(worst))} in 24 hours through a pool holding ${usd(liq(worst))}${dev}.`;
    const second = ` ${c.thinVolume.length} of ${c.n} busy long-tail Solana tokens traded over 50 times their pool liquidity in a day.`;
    worstPost = first.length + second.length <= 250 ? first + second : first;
  }

  return (
    <>
      {snap && c ? (
        <>
          <div className="hero">
            <div>
              <p className="kicker">
                <strong>Fine Print</strong> reads the small print of long-tail Solana tokens: how much money really stands behind the
                volume, and who can still mint, freeze, pause or move holders&apos; tokens.
              </p>
              <h1 className="lede">{c.headline}</h1>
            </div>
            <div>
              {worst && (
                <p className="hero-case">
                  Widest gap:{" "}
                  <Link href={`/token/${worst.mint}`}>
                    <strong>{sym(worst.symbol, worst.mint.slice(0, 6))}</strong>
                  </Link>{" "}
                  on {dexName(worst.dex)} traded <strong>{usd(vol24(worst))}</strong> in 24 hours through a pool holding{" "}
                  <strong>{usd(liq(worst))}</strong>
                  {holdersValid(worst) && worst.holders?.count != null && <>. CoinGecko counted {worst.holders.count.toLocaleString("en-US")} holders</>}
                  {worst.devPct != null && worst.devPct >= 5 && <>, and the creator wallet held {worst.devPct.toFixed(0)}% of supply</>}.{" "}
                  <Link href={`/token/${worst.mint}`}>Read its fine print live</Link>
                </p>
              )}
              {worstPost && <ShareLinks text={worstPost} url={`${SITE_URL}/`} />}
              <p className="muted small" style={{ maxWidth: "var(--measure)", margin: "0 0 18px" }}>
                Census of {c.n} actively traded long-tail tokens taken {utc(snap.takenAt)}: the busiest pools on {c.venues} Solana venues.
                Pools, volume and holders from CoinGecko API; mint authorities and Token-2022 extensions read from each mint account on
                Solana at the same time. Census numbers come from that dated snapshot; launch cohorts further down are re-checked live.
              </p>
            </div>
          </div>
          <StripChart rows={snap.active!.rows} />
          <p className="source">
            Venue and liquidity: <a href={CG}>Powered by CoinGecko API</a> (<code>/onchain/networks/solana/dexes/&#123;dex&#125;/pools</code>,{" "}
            <code>/tokens/multi</code>).
            Powers: Solana RPC <code>getMultipleAccounts</code> on {c.n} mint accounts.
          </p>

          {c.thinVolume.length > 0 && (
            <section className="block" aria-labelledby="thin-h">
              <header>
                <h2 id="thin-h">Volume without depth</h2>
                <p>
                  Tokens whose 24h volume before the snapshot was at least 50 times the liquidity of their most liquid pool. {c.clones.length} tickers
                  in the sample belong to more than one mint, so the mint address is the only reliable name.
                </p>
              </header>
              <div className="table-wrap">
                <table>
                  <thead>
                    <tr>
                      <th>Token</th>
                      <th>Venue</th>
                      <th className="n">24h volume</th>
                      <th className="n">Liquidity</th>
                      <th className="n">Holders</th>
                      <th className="n">Creator holds</th>
                      <th className="n">Same ticker in sample</th>
                      <th className="n">Pool age</th>
                    </tr>
                  </thead>
                  <tbody>
                    {c.thinVolume.slice(0, 12).map((r) => {
                      const same = c.clones.find((k) => k.symbol === tickerKey(r.symbol))?.mints ?? 1;
                      return (
                        <tr key={r.mint}>
                          <td>
                            <Link href={`/token/${r.mint}`}>{sym(r.symbol, r.mint.slice(0, 6))}</Link>{" "}
                            <span className="muted small">{r.mint.slice(0, 4)}…{r.mint.slice(-4)}</span>
                          </td>
                          <td>{dexName(r.dex)}</td>
                          <td className="n">{usd(vol24(r))}</td>
                          <td className="n">{usd(liq(r))}</td>
                          <td className="n">{holdersValid(r) ? (r.holders?.count?.toLocaleString("en-US") ?? "n/a") : "n/a"}</td>
                          <td className="n">{r.devPct != null ? `${r.devPct.toFixed(0)}%` : "n/a"}</td>
                          <td className="n">{same > 1 ? `${same} mints` : "unique"}</td>
                          <td className="n">{ago(r.poolCreatedAt, Date.parse(snap.active!.takenAt))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              <p className="source">
                {c.thinVolume.length} tokens, {usd(c.thinVolumeUsd)} of reported 24h volume in all; showing the 12 with the widest gap. Volume,
                liquidity, holders and creator share: <a href={CG}>Powered by CoinGecko API</a> (<code>/tokens/multi</code>,{" "}
                <code>/tokens/&#123;mint&#125;/info</code>). Pool age is measured at the snapshot.
              </p>
            </section>
          )}

          <section className="block" aria-labelledby="powers-h">
            <header>
              <h2 id="powers-h">The powers people keep</h2>
              <p>
                Each bar counts tokens where a single address can still do this to every holder, read from the mint account on chain.
                Some powers have ordinary reasons: bridges mint wrapped tokens, and regulated issuers must be able to freeze. Fine Print
                reports the power, not the intent.
              </p>
            </header>
            <div className="bars">
              {c.powerCounts.map((p) => (
                <div className="bar-row" key={p.id}>
                  <span>{p.label}</span>
                  <div className="bar-track" aria-hidden>
                    <div className="bar-fill" style={{ width: `${(p.n / c.n) * 100}%` }} />
                  </div>
                  <span className="n num">
                    {p.n} <span className="muted small">/ {c.n}</span>
                  </span>
                </div>
              ))}
            </div>
            <div className="fields" style={{ marginTop: 24 }}>
              <div className="field">
                <span className="cap">Keep any power over holders</span>
                <span className="figure">{share(c.anyPower, c.n)}</span>
                <div className="small muted">
                  {c.anyPower} of {c.n} tokens
                </div>
              </div>
              <div className="field">
                <span className="cap">Tokenized assets that keep one (by CoinGecko category)</span>
                <span className="figure">{c.rwa.n ? share(c.rwa.withPowers, c.rwa.n) : "n/a"}</span>
                <div className="small muted">
                  {c.rwa.withPowers} of {c.rwa.n} stocks, ETFs and other RWAs
                </div>
              </div>
              <div className="field">
                <span className="cap">Other tokens that keep one</span>
                <span className="figure">{share(c.nonRwa.withPowers, c.nonRwa.n)}</span>
                <div className="small muted">
                  {c.nonRwa.withPowers} of {c.nonRwa.n}; {c.nonRwa.mintOrFreeze} can mint or freeze. Includes stock tokens CoinGecko has not
                  categorized
                </div>
              </div>
              <div className="field">
                <span className="cap">Median loss on a $1,000 sell</span>
                <span className="figure">{c.medianSlip1k !== null ? `${c.medianSlip1k.toFixed(1)}%` : "n/a"}</span>
                <div className="small muted">{c.slip1kOver10} tokens lose more than 10%</div>
              </div>
              <div className="field">
                <span className="cap">Median number of holders</span>
                <span className="figure">{c.medianHolders !== null ? Math.round(c.medianHolders).toLocaleString("en-US") : "n/a"}</span>
                <div className="small muted">
                  {c.holdersUnder100} of {c.holderCountKnown} tokens have fewer than 100 (CoinGecko count)
                </div>
              </div>
            </div>
          </section>

          <section className="block" aria-labelledby="reading-h">
            <header>
              <h2 id="reading-h">What the numbers say</h2>
              <p>Written from this snapshot&apos;s numbers by the census code, not by hand.</p>
            </header>
            <div className="reading">
              {c.notes.map((n, i) => (
                <p key={i}>{n}</p>
              ))}
            </div>
          </section>

          <section className="block" aria-labelledby="venue-h">
            <header>
              <h2 id="venue-h">By venue</h2>
              <p>
                Each token counted once, under the venue it was sampled from. Liquidity and sell loss use the token&apos;s most liquid pool.
                Top-10 share counts every address, including pools and launchpad bonding curves, so young tokens sit near 100%.
              </p>
            </header>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Venue</th>
                    <th className="n">Tokens</th>
                    <th className="n">Keep a power</th>
                    <th className="n">Median liquidity</th>
                    <th className="n">Median $1k sell loss</th>
                    <th className="n">Median top-10 share</th>
                  </tr>
                </thead>
                <tbody>
                  {c.byVenue.map((v) => (
                    <tr key={v.dex}>
                      <td>{v.name}</td>
                      <td className="n">{v.n}</td>
                      <td className="n">{share(v.withPowers, v.n)}</td>
                      <td className="n">{usd(v.medianReserve)}</td>
                      <td className="n">{v.medianSlip1k !== null ? `${v.medianSlip1k.toFixed(1)}%` : "n/a"}</td>
                      <td className="n">{v.medianTop10 !== null ? `${v.medianTop10.toFixed(0)}%` : "n/a"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="source">
              Method: {snap.active!.method} Holder shares from <a href={CG}>CoinGecko API</a> token info, available for{" "}
              {c.holdersKnown} tokens{c.holdersInvalid ? `; ${c.holdersInvalid} left out because CoinGecko reported a top-10 share above 100%` : ""}.
            </p>
          </section>

          <section className="block" aria-labelledby="powerlist-h">
            <header>
              <h2 id="powerlist-h">Tokens that keep the strongest powers</h2>
              <p>Mint, freeze, permanent delegate, pause or an active transfer hook. Click any token for its full fine print.</p>
            </header>
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Token</th>
                    <th>Venue</th>
                    <th>Powers</th>
                    <th className="n">Liquidity</th>
                    <th className="n">24h volume</th>
                  </tr>
                </thead>
                <tbody>
                  {snap
                    .active!.rows.filter((r) => holderPowers(r).some((p) => p.severity === "high"))
                    .sort((a, b) => liq(b) - liq(a))
                    .slice(0, 25)
                    .map((r) => (
                      <tr key={r.mint}>
                        <td>
                          <Link href={`/token/${r.mint}`}>{sym(r.symbol, r.mint.slice(0, 6))}</Link>
                          {isRwa(r) && <span className="muted small"> tokenized asset</span>}
                        </td>
                        <td>{dexName(r.dex)}</td>
                        <td className="small">{holderPowers(r).map((p) => POWER_LABELS[p.id]).join(", ")}</td>
                        <td className="n">{usd(liq(r))}</td>
                        <td className="n">{usd(vol24(r))}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
          </section>
        </>
      ) : (
        <>
          <h1 className="lede">The Solana long tail, read clause by clause.</h1>
          <p className="note">No census snapshot yet. Run <code>npm run snapshot</code> to take one.</p>
        </>
      )}

      <section className="block" id="cohorts" aria-labelledby="cohort-h">
        <header>
          <h2 id="cohort-h">Launch cohorts: who is still here?</h2>
          <p>
            Each row is a batch of brand-new Solana pools captured when they appeared. The page re-checks every token in the batch
            right now, so the older a cohort gets, the more it says about how many launches last.
          </p>
        </header>
        {cohorts.length ? (
          <CohortLive
            baselines={cohorts.map((s) => ({
              takenAt: s.launches!.takenAt,
              n: new Set(s.launches!.rows.map((r) => r.mint)).size,
              windowFrom: s.launches!.windowFrom,
              windowTo: s.launches!.windowTo,
            }))}
          />
        ) : (
          <p className="muted">No launch cohorts captured yet.</p>
        )}
      </section>

      <section className="block" aria-labelledby="lookup-h">
        <header>
          <h2 id="lookup-h">Read any token&apos;s fine print</h2>
          <p>Paste a Solana token mint address. You get every power its issuer still holds, who holds it and how deep the exit is.</p>
        </header>
        <TokenLookup />
      </section>
    </>
  );
}
