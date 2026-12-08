import { buildReport } from "@/lib/report";
import { isAddress } from "@/lib/solana";
import { rendered, short, sym, usd, utc } from "@/lib/format";

const CG = "https://www.coingecko.com/en/api?utm_source=fine-print&utm_medium=referral";
const STAMP = { clear: "Clear", read: "Read this", unknown: "Unknown" } as const;

// Compact, iframe-friendly card. Frame headers are set in next.config.ts.
export default async function Embed({ params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isAddress(mint)) return <p style={{ padding: 16 }}>Not a Solana token address.</p>;
  const r = await buildReport(mint);
  const pick = ["mint", "freeze", "program", "holders", "depth"];
  const rows = r.clauses.filter((c) => pick.includes(c.id));
  const total = r.pools.reduce((s, p) => s + p.reserveUsd, 0);
  return (
    <div className="embed-card">
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: 12 }}>
        <strong style={{ fontSize: 18 }}>
          {sym(r.info?.symbol, short(mint))} <span className="muted small" style={{ fontWeight: 400 }}>{rendered(r.info?.name)}</span>
        </strong>
        <span className="small muted">{usd(total)} liquidity</span>
      </div>
      <table style={{ marginTop: 8 }}>
        <tbody>
          {rows.map((c) => (
            <tr key={c.id}>
              <td style={{ fontSize: 14 }}>{c.title}</td>
              <td className="n">
                <span className={`stamp ${c.status}`} style={{ fontSize: 11, padding: "0 6px" }}>
                  {STAMP[c.status]}
                </span>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small muted" style={{ margin: "8px 0 0" }}>
        <a href={`/token/${mint}`} target="_blank" rel="noreferrer">
          Read the full fine print
        </a>
        . Data: <a href={CG} target="_blank" rel="noreferrer">Powered by CoinGecko API</a> and Solana RPC, read {utc(r.generatedAt)}. Not investment advice.
      </p>
    </div>
  );
}
