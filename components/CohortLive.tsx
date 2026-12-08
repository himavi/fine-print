"use client";

import { useEffect, useState } from "react";

type Check = {
  takenAt: string;
  checkedAt: string;
  ageHours: number;
  n: number;
  listed: number;
  alive: number;
  liquidOnly: number;
  graduated: number;
  gradKnown: number;
  byDex: { dex: string; n: number; alive: number; graduated: number }[];
  best: { mint: string; symbol: string; reserveUsd: number; volH24: number }[];
};
type Resp = { checkedAt: string; cohorts: ({ ok: true; check: Check } | { ok: false; takenAt: string; error: string })[] };

const DEX: Record<string, string> = {
  "pump-fun": "Pump.fun",
  pumpswap: "PumpSwap",
  "meteora-dbc": "Meteora DBC",
  "meteora-damm-v2": "Meteora DAMM v2",
  "bags-fm": "Bags",
  stonkfun: "Stonk.fun",
  raydium: "Raydium",
  "raydium-launchlab": "LaunchLab",
  "letsbonk-fun": "LetsBonk",
};

function age(h: number) {
  if (h < 1) return `${Math.max(1, Math.round(h * 60))} min`;
  if (h < 48) return `${Math.round(h)} h`;
  return `${(h / 24).toFixed(1)} days`;
}
function money(n: number) {
  if (n >= 1e9) return `$${(n / 1e9).toFixed(1)}B`;
  if (n >= 1e6) return `$${(n / 1e6).toFixed(1)}M`;
  if (n >= 1e3) return `$${(n / 1e3).toFixed(1)}k`;
  return `$${n.toFixed(0)}`;
}
function utc(iso: string) {
  return `${iso.slice(0, 10)} ${iso.slice(11, 16)} UTC`;
}

export function CohortLive({ baselines }: { baselines: { takenAt: string; n: number; windowFrom: string | null; windowTo: string | null }[] }) {
  const [data, setData] = useState<Resp | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function load() {
    setBusy(true);
    setErr(null);
    try {
      const r = await fetch("/api/cohorts");
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      setData(await r.json());
    } catch (e) {
      setErr(`The live re-check did not finish (${(e as Error).message}). CoinGecko's keyless API allows only a few calls a minute; try again shortly.`);
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    load();
  }, []);

  return (
    <div>
      {!data && !err && (
        <p className="muted" aria-live="polite">
          Re-checking {baselines.reduce((s, b) => s + b.n, 0)} launched tokens against CoinGecko right now…
        </p>
      )}
      {err && (
        <p className="note" role="status">
          {err}{" "}
          <button className="ghost" onClick={load} disabled={busy} style={{ marginLeft: 8, padding: "4px 10px" }}>
            {busy ? "Checking…" : "Check again"}
          </button>
        </p>
      )}
      {data && (
        <div className="table-wrap">
          <table>
            <thead>
              <tr>
                <th>Cohort captured</th>
                <th>Pools born</th>
                <th className="n">Tokens</th>
                <th className="n">Age now</th>
                <th className="n">Still alive</th>
                <th className="n">Liquid but quiet</th>
                <th className="n">Graduated</th>
                <th>Largest survivors</th>
              </tr>
            </thead>
            <tbody>
              {data.cohorts.map((c, i) => {
                const b = baselines[i];
                if (!c.ok)
                  return (
                    <tr key={c.takenAt}>
                      <td>{utc(c.takenAt)}</td>
                      <td colSpan={7} className="muted">
                        Re-check failed: {c.error}
                      </td>
                    </tr>
                  );
                const k = c.check;
                return (
                  <tr key={k.takenAt}>
                    <td>{utc(k.takenAt)}</td>
                    <td className="small muted">
                      {b?.windowFrom ? `${b.windowFrom.slice(11, 16)} to ${b.windowTo?.slice(11, 16)} UTC` : ""}
                      <br />
                      {k.byDex.map((d) => `${DEX[d.dex] ?? d.dex} ${d.n}`).join(", ")}
                    </td>
                    <td className="n">{k.n}</td>
                    <td className="n">{age(k.ageHours)}</td>
                    <td className="n">
                      <strong>{k.alive}</strong> ({((k.alive / k.n) * 100).toFixed(1)}%)
                    </td>
                    <td className="n">{k.liquidOnly}</td>
                    <td className="n">
                      {k.graduated}
                      {k.gradKnown ? ` of ${k.gradKnown}` : ""}
                    </td>
                    <td className="small">
                      {k.best.length
                        ? k.best.map((t, j) => (
                            <span key={t.mint}>
                              {j > 0 && ", "}
                              <a href={`/token/${t.mint}`}>{t.symbol || t.mint.slice(0, 6)}</a> {money(t.reserveUsd)}
                            </span>
                          ))
                        : "none"}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="source">
            Alive means at least $1,000 of liquidity in the token&apos;s most liquid pool and $1,000 of 24h volume across its pools at
            the moment of the re-check ({utc(data.checkedAt)}). Largest survivors are ranked by that pool&apos;s liquidity. Graduated means the launchpad bonding curve completed and the token moved to an open pool.
            Re-checked live with CoinGecko API{" "}
            <code>/onchain/networks/solana/tokens/multi</code>, cached for an hour.
          </p>
        </div>
      )}
    </div>
  );
}
