export function usd(n: number | null | undefined, opts: { precise?: boolean } = {}) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "n/a";
  const a = Math.abs(n);
  if (a >= 1e9) return `$${(n / 1e9).toFixed(a >= 1e10 ? 0 : 1)}B`;
  if (a >= 1e6) return `$${(n / 1e6).toFixed(a >= 1e7 ? 0 : 1)}M`;
  if (a >= 1e4) return `$${(n / 1e3).toFixed(0)}k`;
  if (a >= 1e3) return `$${(n / 1e3).toFixed(1)}k`;
  if (a === 0) return "$0";
  // Sub-cent amounts (dust pools) would otherwise round to a misleading "$0.00".
  if (a < 0.01 && !opts.precise) return n < 0 ? "-<$0.01" : "<$0.01";
  if (a >= 1 || !opts.precise) return `$${n.toFixed(a >= 100 ? 0 : 2)}`;
  // Tiny prices: keep 3 significant digits.
  return `$${n.toPrecision(3)}`;
}

export function pct(n: number | null | undefined, digits = 0) {
  if (n === null || n === undefined || !Number.isFinite(n)) return "n/a";
  return `${n.toFixed(digits)}%`;
}

export function share(part: number, whole: number) {
  if (!whole) return "n/a";
  const p = (part / whole) * 100;
  return `${p < 10 && p > 0 ? p.toFixed(1) : Math.round(p)}%`;
}

export function short(addr: string, n = 4) {
  return addr.length > 2 * n + 1 ? `${addr.slice(0, n)}…${addr.slice(-n)}` : addr;
}

export function ago(iso: string | null | undefined, now = Date.now()) {
  if (!iso) return "unknown age";
  const s = Math.max(0, (now - Date.parse(iso)) / 1000);
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400 * 2) return `${Math.round(s / 3600)} h`;
  if (s < 86400 * 60) return `${Math.round(s / 86400)} days`;
  if (s < 86400 * 730) return `${Math.round(s / 86400 / 30)} months`;
  return `${(s / 86400 / 365).toFixed(1)} years`;
}

export function utc(iso: string) {
  const d = new Date(iso);
  return `${d.toISOString().slice(0, 10)} ${d.toISOString().slice(11, 16)} UTC`;
}

export function median(xs: number[]) {
  const a = xs.filter((x) => Number.isFinite(x)).sort((p, q) => p - q);
  if (!a.length) return null;
  const m = Math.floor(a.length / 2);
  return a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
}

/**
 * Share of value lost when selling `sellUsd` into a constant-product pool holding
 * `reserveUsd` in total (half on each side): s / (Q + s), Q = reserve / 2. Fees ignored.
 * Concentrated-liquidity pools can be deeper or shallower near the price; this is an estimate.
 */
export function sellSlippage(reserveUsd: number, sellUsd: number) {
  const q = reserveUsd / 2;
  if (q <= 0) return 1;
  return sellUsd / (q + sellUsd);
}

export const DEX_NAMES: Record<string, string> = {
  raydium: "Raydium",
  "raydium-clmm": "Raydium CLMM",
  "raydium-launchlab": "LaunchLab",
  orca: "Orca",
  meteora: "Meteora",
  "meteora-damm-v2": "Meteora DAMM v2",
  "meteora-dbc": "Meteora DBC",
  pumpswap: "PumpSwap",
  "pump-fun": "Pump.fun",
  "letsbonk-fun": "LetsBonk",
  "bags-fm": "Bags",
  fluxbeam: "FluxBeam",
  stonkfun: "Stonk.fun",
};

export const dexName = (id: string) => DEX_NAMES[id] ?? id.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase());

// Bidirectional control characters (embeddings, overrides, isolates, LRM/RLM, ALM). Some tokens hide a right-to-left
// override in their ticker so that wallets display, say, "TEN" as "NET". Never render them raw: on a page they also
// flip the text that follows them.
const BIDI_RE = "[\u202A-\u202E\u2066-\u2069\u200E\u200F\u061C]";

export const hasBidi = (s: string | null | undefined) => !!s && new RegExp(BIDI_RE).test(s);

/** The characters as stored, with bidi controls removed (what a search or an exchange listing matches on). */
export const plain = (s: string | null | undefined) => (s ?? "").replace(new RegExp(BIDI_RE, "g"), "");

/** How a wallet renders a name that starts with a right-to-left override or embedding (for Latin text: reversed). */
export function rendered(s: string | null | undefined) {
  const v = s ?? "";
  if (!/[\u202E\u202B]/.test(v)) return plain(v);
  return [...plain(v)].reverse().join("");
}

/** Safe label for a ticker or name: how wallets show it, plus the stored characters when a bidi override hides them. */
export function sym(s: string | null | undefined, fallback = "") {
  const p = plain(s);
  if (!p) return fallback;
  const r = rendered(s);
  return r !== p ? `${r} (stored as ${p})` : p;
}

/** A pool name such as "TEN / SOL" with each side rendered on its own, so an override in one ticker cannot flip the pair. */
export const poolName = (s: string | null | undefined) => (s ?? "").split(" / ").map(rendered).join(" / ");
