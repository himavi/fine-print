"use client";

import { useEffect, useState } from "react";
import { sym } from "@/lib/format";

type Row = {
  mint: string;
  amount: number;
  symbol: string | null;
  name: string | null;
  image: string | null;
  priceUsd: number | null;
  valueUsd: number | null;
  liquidityUsd: number | null;
  tracked: boolean | null;
  powers: { id: string; label: string; severity: string }[];
};
type Resp = { owner: string; checkedAt: string; total: number; pricingError: string | null; rows: Row[] } | { error: string };

type Provider = { connect: () => Promise<{ publicKey: { toString(): string } }>; publicKey?: { toString(): string } | null };

function injected(): { name: string; p: Provider }[] {
  const w = window as unknown as Record<string, any>;
  const out: { name: string; p: Provider }[] = [];
  if (w.phantom?.solana?.isPhantom) out.push({ name: "Phantom", p: w.phantom.solana });
  if (w.solflare?.isSolflare) out.push({ name: "Solflare", p: w.solflare });
  if (w.backpack?.solana) out.push({ name: "Backpack", p: w.backpack.solana });
  if (!out.length && w.solana?.connect) out.push({ name: "Solana wallet", p: w.solana });
  return out;
}

const ADDR = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const money = (n: number | null) =>
  n === null ? "n/a" : n >= 1e9 ? `$${(n / 1e9).toFixed(1)}B` : n >= 1e6 ? `$${(n / 1e6).toFixed(1)}M` : n >= 1e3 ? `$${(n / 1e3).toFixed(1)}k` : `$${n.toFixed(2)}`;

export function WalletCheck() {
  const [wallets, setWallets] = useState<{ name: string; p: Provider }[]>([]);
  const [addr, setAddr] = useState("");
  const [busy, setBusy] = useState(false);
  const [data, setData] = useState<Resp | null>(null);

  useEffect(() => {
    setWallets(injected());
    // Shareable links: /wallet?address=<owner> runs the check straight away.
    const a = new URLSearchParams(window.location.search).get("address");
    if (a) {
      setAddr(a);
      check(a);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  async function check(owner: string) {
    if (!ADDR.test(owner)) {
      setData({ error: "That is not a Solana address. Paste a wallet address of 32 to 44 letters and digits." });
      return;
    }
    setBusy(true);
    setData(null);
    window.history.replaceState(null, "", `?address=${owner}`);
    try {
      const r = await fetch(`/api/wallet/${owner}`);
      setData(await r.json());
    } catch (e) {
      setData({ error: `The check did not finish: ${(e as Error).message}` });
    } finally {
      setBusy(false);
    }
  }

  async function connect(p: Provider) {
    try {
      const res = await p.connect();
      const a = res?.publicKey?.toString() ?? p.publicKey?.toString() ?? "";
      setAddr(a);
      await check(a);
    } catch (e) {
      setData({ error: `The wallet did not connect: ${(e as Error).message}` });
    }
  }

  const rows = data && "rows" in data ? data.rows : [];
  const flagged = rows.filter((r) => r.powers.some((p) => p.severity === "high"));

  return (
    <div>
      <div style={{ display: "flex", gap: 10, flexWrap: "wrap", marginBottom: 14 }}>
        {wallets.map((w) => (
          <button key={w.name} className="ghost" onClick={() => connect(w.p)} disabled={busy}>
            Connect {w.name}
          </button>
        ))}
        {!wallets.length && <span className="muted small">No browser wallet found. Paste an address instead.</span>}
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          check(addr.trim());
        }}
      >
        <div className="lookup">
          <input aria-label="Solana wallet address" placeholder="Wallet address" value={addr} onChange={(e) => setAddr(e.target.value)} spellCheck={false} autoComplete="off" />
          <button type="submit" disabled={busy}>
            {busy ? "Reading…" : "Check wallet"}
          </button>
        </div>
      </form>

      {data && "error" in data && (
        <p className="note" role="alert" style={{ marginTop: 16 }}>
          {data.error}
        </p>
      )}

      {data && "rows" in data && rows.length === 0 && (
        <p className="note" role="status" style={{ marginTop: 16 }}>
          This address holds no SPL or Token-2022 tokens right now, so there is nothing to read. Read from Solana at{" "}
          {data.checkedAt.slice(11, 16)} UTC.
        </p>
      )}

      {data && "rows" in data && rows.length > 0 && (
        <section className="block" style={{ marginTop: 32 }} aria-live="polite">
          <header>
            <h2>
              {flagged.length
                ? `${flagged.length} of ${rows.length} tokens give an issuer a strong power over you`
                : `None of the ${rows.length} tokens give an issuer a strong power over you`}
            </h2>
            <p>
              Strong powers: mint more, freeze your account, move your tokens, pause transfers or run a transfer hook.
              {data.total > rows.length && ` Showing the first ${rows.length} of ${data.total} tokens.`}
            </p>
          </header>
          {data.pricingError && (
            <p className="note" role="status">
              Prices are missing because CoinGecko did not answer ({data.pricingError}). Powers are still read from the chain.
            </p>
          )}
          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Token</th>
                  <th className="n">Value</th>
                  <th className="n">Top pool liquidity</th>
                  <th>Powers the issuer keeps</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.mint}>
                    <td>
                      <a href={`/token/${r.mint}`}>{sym(r.symbol, r.mint.slice(0, 6) + "…")}</a>
                      {r.tracked === false && <span className="muted small"> not on CoinGecko</span>}
                    </td>
                    <td className="n">{money(r.valueUsd)}</td>
                    <td className="n">{money(r.liquidityUsd)}</td>
                    <td className="small" style={{ color: r.powers.some((p) => p.severity === "high") ? "var(--stamp)" : undefined }}>
                      {r.powers.length ? r.powers.map((p) => p.label).join(", ") : "None"}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="source">
            Balances and powers: Solana RPC <code>getTokenAccountsByOwner</code> and <code>getMultipleAccounts</code>. Prices and
            liquidity:{" "}
            <a href="https://www.coingecko.com/en/api?utm_source=fine-print&utm_medium=referral" target="_blank" rel="noreferrer">
              Powered by CoinGecko API
            </a>
            .
          </p>
        </section>
      )}
    </div>
  );
}
