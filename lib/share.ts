// What a shared token link says: the two or three most striking clauses of a report, as short lines built from the
// report's own numbers (never from parsed prose), plus the prefilled text for a "Share on X" link. The token page, its
// Open Graph image and its og:description all use these, so the card, the preview and the post cannot disagree.
import type { Report } from "./report.ts";
import { WALLET_KINDS } from "./report.ts";
import { plain, rendered, sellSlippage, short, usd } from "./format.ts";

export const SITE_URL = (process.env.SITE_URL ?? "https://fine-print-five.vercel.app").replace(/\/$/, "");

export type Highlight = { text: string; tone: "read" | "clear" };

// Issuer powers as verb phrases, most serious first.
const POWER_VERBS: [string, string][] = [
  ["permanentDelegate", "move holders' tokens"],
  ["mint", "mint more"],
  ["freeze", "freeze accounts"],
  ["pausable", "pause transfers"],
  ["transferHook", "run code on every transfer"],
  ["transferFee", "take a fee on transfers"],
  ["defaultFrozen", "start new accounts frozen"],
  ["transferHookSlot", "switch on a transfer hook"],
  ["mintClose", "close the mint"],
];

const pct0 = (p: number) => (p >= 99.95 ? "over 99.9%" : p < 1 || p >= 99 ? `${p.toFixed(1)}%` : `${p.toFixed(0)}%`);

function list(xs: string[]) {
  return xs.length <= 1 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`;
}

/** The ticker as wallets show it (bidi controls resolved), or a short mint. */
export function shareSymbol(r: Report) {
  return rendered(r.info?.symbol) || short(r.mint);
}

/** Up to `max` lines: flagged facts first (most striking first), then calm facts to fill. */
export function highlights(r: Report, max = 3): Highlight[] {
  const read: { score: number; text: string }[] = [];
  const clear: string[] = [];
  const info = r.info;
  const pools = r.pools;
  const total = pools.reduce((s, p) => s + p.reserveUsd, 0);
  const p24 = pools.reduce((s, p) => s + p.volH24, 0);
  const deepest = pools[0] ?? null;

  if (info && rendered(info.symbol) !== plain(info.symbol))
    read.push({ score: 90, text: `Wallets show the ticker as "${rendered(info.symbol)}", but it is stored as "${plain(info.symbol)}"` });

  if (pools.length) {
    const turnover = total > 0 ? p24 / total : null;
    const against = pools.length === 1 ? `through a pool holding ${usd(total)}` : `against ${usd(total)} of liquidity`;
    if (p24 >= 10_000 && (turnover === null || turnover >= 50)) {
      const times = turnover === null ? "" : turnover >= 1000 ? " (over 1,000x)" : ` (${Math.round(turnover)}x)`;
      read.push({ score: 100, text: `Traded ${usd(p24)} in 24 hours ${against}${times}` });
    } else if (p24 < 1000) {
      read.push({ score: 40, text: `Only ${usd(p24)} traded in the last 24 hours` });
    } else {
      clear.push(`${usd(p24)} traded in 24 hours ${against}`);
    }
  }

  if (r.facts) {
    const ids = new Set(r.facts.powers.filter((p) => p.severity !== "low").map((p) => p.id));
    const verbs = POWER_VERBS.filter(([id]) => ids.has(id)).map(([, v]) => v);
    if (ids.size && !verbs.length) {
      // A power the card has no short phrase for (such as non-transferable): say nothing rather than "Clear".
    } else if (verbs.length) {
      const shown = verbs.slice(0, 4);
      const text = verbs.length > shown.length ? `${shown.join(", ")} and more` : list(shown);
      read.push({ score: 95, text: `The issuer can still ${text}` });
    } else {
      clear.push(
        r.facts.program === "spl-token"
          ? "Mint and freeze revoked on chain: supply is fixed"
          : "Mint and freeze revoked; no Token-2022 power over balances",
      );
    }
  }

  const dev = r.devLive?.pct ?? info?.developerPct ?? null;
  const devShown = dev != null && dev > 5;
  if (devShown) read.push({ score: 85, text: `The creator's wallet holds ${pct0(dev!)} of supply` });

  if (deepest) {
    const loss = sellSlippage(deepest.reserveUsd, 1000) * 100;
    if (loss > 10) read.push({ score: 70, text: `A $1,000 sell would lose ${pct0(loss)} to price impact` });
    else clear.push(`A $1,000 sell loses about ${loss < 0.1 ? "less than 0.1%" : `${loss.toFixed(1)}%`} to price impact`);
  }

  // Holder concentration: wallets only when the top holders were classified, as on the page.
  if (info?.holders?.top10 != null && !devShown) {
    const wallets = r.holders ? r.holders.filter((x) => WALLET_KINDS.has(x.kind)).slice(0, 10).reduce((s, x) => s + (x.pct ?? 0), 0) : null;
    if (wallets !== null && wallets > 50) read.push({ score: 60, text: `The 10 largest wallets hold ${pct0(wallets)} of supply` });
    // The page flags concentration on the top 10 addresses, pools, vaults and exchange accounts included.
    else if (info.holders.top10 > 50)
      read.push({ score: 50, text: `The 10 largest addresses, pools and vaults included, hold ${pct0(info.holders.top10)} of supply` });
  }

  if (info?.gtScore != null) {
    if (info.gtScore < 50) read.push({ score: 30, text: `GeckoTerminal score ${info.gtScore.toFixed(0)} out of 100` });
    else clear.push(`GeckoTerminal score ${info.gtScore.toFixed(0)} out of 100`);
  }

  const out: Highlight[] = read
    .sort((a, b) => b.score - a.score)
    .slice(0, max)
    .map((x) => ({ text: x.text, tone: "read" as const }));
  for (const text of clear) if (out.length < max) out.push({ text, tone: "clear" });
  return out;
}

export const tokenUrl = (mint: string) => `${SITE_URL}/token/${mint}`;

// "The creator's wallet holds..." reads as "the creator's wallet holds..." mid-sentence; names such as GeckoTerminal stay.
const mid = (t: string) => t.replace(/^([A-Z])([a-z]*\s)/, (_, a: string, b: string) => a.toLowerCase() + b);

const joined = (lines: string[]) => lines.map((t, i) => (i ? mid(t) : t)).join("; ");

/** One line for og:description: the two most striking clauses. */
export function shareSummary(r: Report) {
  const h = highlights(r, 2);
  return h.length ? `${joined(h.map((x) => x.text))}.` : "";
}

/** Prefilled post text, kept well under X's 280 characters (the URL is sent separately and counts as 23). */
export function shareText(r: Report) {
  const lines = highlights(r, 2).map((x) => x.text);
  let text = `The fine print on ${shareSymbol(r)}: ${mid(joined(lines))}.`;
  if (text.length > 220) text = `The fine print on ${shareSymbol(r)}: ${mid(lines[0])}.`;
  return lines.length ? text : `The fine print on ${shareSymbol(r)}, read clause by clause:`;
}

export function xIntent(text: string, url: string) {
  return `https://x.com/intent/post?text=${encodeURIComponent(text)}&url=${encodeURIComponent(url)}`;
}
