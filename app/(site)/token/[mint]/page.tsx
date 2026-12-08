import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { cache } from "react";
import { buildReport } from "@/lib/report";
import { isAddress } from "@/lib/solana";
import { ago, dexName, plain, poolName, rendered, short, sym, usd, utc } from "@/lib/format";
import { Sparkline } from "@/components/Sparkline";
import { CopyEmbed } from "@/components/CopyEmbed";
import { TokenLookup } from "@/components/TokenLookup";
import { ShareLinks } from "@/components/ShareLinks";
import { shareSummary, shareText, tokenUrl } from "@/lib/share";

const CG = "https://www.coingecko.com/en/api?utm_source=fine-print&utm_medium=referral";

// One report per request: generateMetadata and the page share it.
const getReport = cache(buildReport);

export async function generateMetadata({ params }: { params: Promise<{ mint: string }> }): Promise<Metadata> {
  const { mint } = await params;
  if (!isAddress(mint)) return { title: "Not a token address | Fine Print" };
  const r = await getReport(mint).catch(() => null);
  const symbol = r?.info?.symbol ? rendered(r.info.symbol) : null;
  const label = symbol ? `${symbol} (${short(mint)})` : short(mint);
  const summary = r ? shareSummary(r) : "";
  const description = `${summary ? `${summary} ` : ""}What ${symbol ?? "this Solana token"}'s mint account allows, who holds it and how deep its exit is: CoinGecko onchain data checked against the Solana chain.`;
  const title = `${label}: the fine print`;
  // No images here: the colocated opengraph-image.tsx draws this token's own card, and an explicit image would override it.
  return {
    title: `${title} | Fine Print`,
    description,
    openGraph: { title, description, siteName: "Fine Print", type: "article", url: `/token/${mint}` },
    twitter: { card: "summary_large_image", title, description },
  };
}

const STAMP = { clear: "Clear", read: "Read this", unknown: "Unknown" } as const;

export default async function TokenPage({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isAddress(mint)) notFound();
  const r = await getReport(mint);
  const name = rendered(r.info?.name) || poolName(r.pools[0]?.name).split(" / ")[0] || short(mint);
  const symbol = plain(r.info?.symbol) ? sym(r.info?.symbol) : "";
  const flagged = r.clauses.filter((c) => c.status === "read").length;
  const span = r.ohlcv.length > 1 ? r.ohlcv.at(-1)!.t - r.ohlcv[0].t : null;

  if (!r.info && !r.pools.length && !r.facts) {
    return (
      <>
        <h1 className="lede">Nothing to read for {short(mint)}.</h1>
        <p className="note">
          {r.errors.length
            ? "Some sources did not answer, so Fine Print could not tell whether this is a token. Reload in a minute."
            : "CoinGecko lists no token or pools at this address, and Solana has no token mint at it. It may be a wallet, a program or a pool address."}
        </p>
        <p>
          If it is a wallet, <Link href={`/wallet?address=${mint}`}>check the tokens it holds</Link>. Otherwise paste a token&apos;s
          mint address:
        </p>
        <TokenLookup />
        {r.errors.length > 0 && (
          <details className="small muted" style={{ marginTop: 16 }}>
            <summary>Technical details</summary>
            {r.errors.join("; ")}
          </details>
        )}
      </>
    );
  }

  return (
    <>
      <div className="token-head">
        {r.info?.image ? <img src={r.info.image} alt="" width={64} height={64} /> : <span className="ph" aria-hidden />}
        <div>
          <h1>
            {name} {symbol && <span className="muted" style={{ fontWeight: 500 }}>{symbol}</span>}
          </h1>
          <div className="mono-addr">{mint}</div>
        </div>
        <div className="small muted token-meta">
          {flagged ? `${flagged} clause${flagged > 1 ? "s" : ""} to read` : "No clauses flagged"}
          <br />
          Read {utc(r.generatedAt)}
        </div>
      </div>

      <ShareLinks text={shareText(r)} url={tokenUrl(mint)} embed="#embed" />

      {r.errors.length > 0 && (
        <p className="note" role="status">
          Some sources did not answer, so parts of this page are missing: {r.errors.join("; ")}.
          {r.cgMode === "public"
            ? " The app is running on CoinGecko's keyless API, which allows only a few calls a minute. Reload in a minute."
            : r.errors.some((e) => e.includes(" 429 "))
              ? " CoinGecko is limiting requests right now. The chain reads above are complete; reload in a minute for market data."
              : ""}
        </p>
      )}

      <section className="clauses" aria-label="Fine print">
        {r.clauses.map((c) => (
          <article className="clause" key={c.id}>
            <div>
              <h3>{c.title}</h3>
              <div className="src">{c.source}</div>
            </div>
            <div>
              <p className="finding">{c.finding}</p>
              {c.detail && c.detail.length > 0 && (
                <details>
                  <summary>Details</summary>
                  <ul>
                    {c.detail.map((d, i) => (
                      <li key={i}>{d}</li>
                    ))}
                  </ul>
                </details>
              )}
            </div>
            <div className="stamp-cell">
              <span className={`stamp ${c.status}`}>{STAMP[c.status]}</span>
            </div>
          </article>
        ))}
      </section>

      <div className="two-col" style={{ marginTop: 48 }}>
        <section aria-labelledby="pools-h">
          <h2 id="pools-h">Where it trades</h2>
          {r.pools.length ? (
            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Pool</th>
                    <th>Venue</th>
                    <th className="n">Liquidity</th>
                    <th className="n">24h volume</th>
                    <th className="n">Age</th>
                  </tr>
                </thead>
                <tbody>
                  {r.pools.slice(0, 10).map((p) => (
                    <tr key={p.address}>
                      <td>
                        <a href={`https://www.geckoterminal.com/solana/pools/${p.address}?utm_source=fine-print&utm_medium=referral`} target="_blank" rel="noreferrer">
                          {poolName(p.name)}
                        </a>
                      </td>
                      <td>{dexName(p.dex)}</td>
                      <td className="n">{usd(p.reserveUsd)}</td>
                      <td className="n">{usd(p.volH24)}</td>
                      <td className="n">{ago(p.createdAt)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="muted">CoinGecko lists no pools for this token.</p>
          )}
          <p className="source">
            <a href={CG}>Powered by CoinGecko API</a>: <code>/onchain/networks/solana/tokens/&#123;mint&#125;/pools</code>
          </p>
        </section>
        <section aria-labelledby="price-h">
          <h2 id="price-h">{span && span < 6.5 * 86400 ? `Last ${ago(new Date(r.ohlcv[0].t * 1000).toISOString())}` : "Last 7 days"}</h2>
          {r.ohlcvPool && (
            <p className="muted small" style={{ margin: "0 0 8px" }}>
              Hourly close in the deepest pool ({poolName(r.ohlcvPool.name)}), price now {usd(r.ohlcvPool.priceUsd, { precise: true })}
              {span && span < 6.5 * 86400 ? ". The pool has less than 7 days of history." : ""}
            </p>
          )}
          <Sparkline points={r.ohlcv} />
          <p className="source">
            <a href={CG}>Powered by CoinGecko API</a>: pool OHLCV, hourly. Bars show hourly volume.
          </p>
        </section>
      </div>

      {r.holders && (
        <section className="block" aria-labelledby="holders-h">
          <header>
            <h2 id="holders-h">Top holders, sorted into wallets and programs</h2>
            <p>CoinGecko lists the addresses; Fine Print reads each one&apos;s owner program on Solana to tell pools and escrows from people.</p>
          </header>
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th className="n">Rank</th>
                  <th>Address</th>
                  <th>What it is</th>
                  <th className="n">Share of supply</th>
                </tr>
              </thead>
              <tbody>
                {r.holders.map((h) => (
                  <tr key={h.address}>
                    <td className="n">{h.rank}</td>
                    <td>
                      <a href={`https://solscan.io/account/${h.address}`} target="_blank" rel="noreferrer">
                        {short(h.address, 6)}
                      </a>
                      {h.label && <span className="muted small"> {h.label}</span>}
                    </td>
                    <td>{h.kind}</td>
                    <td className="n">{h.pct != null ? `${h.pct.toFixed(2)}%` : "n/a"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="source">
            <a href={CG}>Powered by CoinGecko API</a> top holders; owner programs from Solana RPC <code>getMultipleAccounts</code>.
          </p>
        </section>
      )}

      <section className="block" id="embed" aria-labelledby="embed-h">
        <header>
          <h2 id="embed-h">Embed this card</h2>
          <p>
            A live fine-print card for newsletters and blogs. Paste the snippet into your page; it re-reads the chain and CoinGecko each
            time it loads. Sharing the link instead shows a preview card with this token&apos;s own numbers.
          </p>
        </header>
        <CopyEmbed mint={mint} />
        <p className="small muted" style={{ marginTop: 10 }}>
          Or fetch the same data as JSON: <Link href={`/api/report/${mint}`}>/api/report/{short(mint)}</Link>
        </p>
      </section>
    </>
  );
}
