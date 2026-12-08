// Pure aggregation over a committed snapshot: no network calls here.
import type { ActiveRow, Snapshot } from "./snapshot-types.ts";
import { dexName, hasBidi, median, plain, rendered, sellSlippage, share, sym, usd } from "./format.ts";

export const POWER_LABELS: Record<string, string> = {
  mint: "Can mint more",
  freeze: "Can freeze holders",
  permanentDelegate: "Can move anyone's tokens",
  transferHook: "Runs code on every transfer",
  pausable: "Can pause all transfers",
  defaultFrozen: "New accounts start frozen",
  transferFee: "Charges a transfer fee",
  nonTransferable: "Cannot be transferred",
  transferHookSlot: "Hook can be attached later",
  metadataMutable: "Name and image can change",
};

/** The powers that change what a holder can do with their own tokens. */
export const HOLDER_POWERS = ["mint", "freeze", "permanentDelegate", "transferHook", "pausable", "defaultFrozen", "transferFee", "nonTransferable"];

export const hasInfo = (r: ActiveRow) => r.cgMintAuthority != null || r.gtScore != null || r.holders != null;
export const isRwa = (r: ActiveRow) => r.categories.some((c) => /stock|equit|etf|rwa|real.world|tokenized|commodit|treasur/i.test(c));
/** A 0% transfer fee that could be raised later is recorded with severity "low" and is not counted as a live power. */
export const isHolderPower = (p: { id: string; severity?: string }) =>
  HOLDER_POWERS.includes(p.id) && !(p.id === "transferFee" && p.severity === "low");
export const holderPowers = <P extends { id: string; severity?: string }>(r: { powers: P[] }): P[] => r.powers.filter(isHolderPower);

/**
 * Liquidity of the token's most liquid pool (both sides, CoinGecko reserve_in_usd).
 * Uses the sampled pool's value read at snapshot time, unless CoinGecko names a different, deeper pool as the token's top pool.
 */
export const liq = (r: ActiveRow) =>
  r.deepestPool && r.deepestPool !== r.pool && (r.deepestReserveUsd ?? 0) > r.reserveUsd ? r.deepestReserveUsd! : r.reserveUsd;
export const vol24 = (r: ActiveRow) => r.tokenVolH24 ?? r.volH24;

/**
 * CoinGecko's holder distribution is occasionally inconsistent (a top-10 share above 100% of supply, seen alongside a
 * holder count that later reads very differently). Such rows are left out of holder statistics rather than guessed at.
 * Shares of 100.0001% are rounding and are kept.
 */
/** A ticker as a holder sees it in a wallet, case-folded: two mints with the same key look identical. */
export const tickerKey = (s: string | null | undefined) => rendered(s).toUpperCase();

export const holdersValid = (r: ActiveRow) => r.holders != null && (r.holders.top10 == null || r.holders.top10 <= 100.01);

const andList = (xs: string[]) => (xs.length < 2 ? xs.join("") : `${xs.slice(0, -1).join(", ")} and ${xs.at(-1)}`);

export type VenueStat = {
  dex: string;
  name: string;
  n: number;
  withPowers: number;
  medianReserve: number | null;
  medianTop10: number | null;
  medianSlip1k: number | null;
};

export type Census = {
  n: number;
  venues: number;
  powerCounts: { id: string; label: string; n: number }[];
  anyPower: number;
  rwa: { n: number; withPowers: number };
  nonRwa: { n: number; withPowers: number; mintOrFreeze: number };
  holdersKnown: number;
  holdersInvalid: number;
  medianHolders: number | null;
  holdersUnder100: number;
  holderCountKnown: number;
  medianTop10: number | null;
  top10Over50: number;
  medianSlip1k: number | null;
  slip1kOver10: number;
  thinVolume: ActiveRow[]; // 24h volume at least 50x total liquidity
  thinVolumeUsd: number;
  thinMedianHolders: number | null;
  spoofed: ActiveRow[]; // names hiding a bidirectional override character
  ghostVenues: { dex: string; name: string; n: number; thin: number }[]; // venues where most sampled tokens are thin
  clones: { symbol: string; mints: number }[]; // tickers used by more than one mint in the sample
  cloneTokens: number;
  twins: { dex: string; name: string; n: number; of: number; liqLo: number; liqHi: number; volMed: number; symbols: string[] }[];
  cgChainDisagree: ActiveRow[];
  byVenue: VenueStat[];
  headline: string;
  notes: string[];
};

export function census(s: Snapshot): Census | null {
  const rows = s.active?.rows ?? [];
  if (!rows.length) return null;
  const n = rows.length;
  const powerCounts = HOLDER_POWERS.map((id) => ({
    id,
    label: POWER_LABELS[id],
    n: rows.filter((r) => holderPowers(r).some((p) => p.id === id)).length,
  }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n);
  const anyPower = rows.filter((r) => holderPowers(r).length > 0).length;
  // Categories exist only for tokens that got a CoinGecko token-info call, so compare within those.
  const infoRows = rows.filter(hasInfo);
  const rwaRows = infoRows.filter(isRwa);
  const other = infoRows.filter((r) => !isRwa(r));
  const mintOrFreeze = other.filter((r) => r.powers.some((p) => p.id === "mint" || p.id === "freeze")).length;
  const withHolders = rows.filter((r) => holdersValid(r) && r.holders?.top10 != null);
  const holdersInvalid = rows.filter((r) => r.holders != null && !holdersValid(r)).length;
  const counts = rows.filter((r) => holdersValid(r) && r.holders?.count != null).map((r) => r.holders!.count!);
  const spoofed = rows.filter((r) => hasBidi(r.symbol) || hasBidi(r.name));
  const top10s = withHolders.map((r) => r.holders!.top10!);
  const slips = rows.map((r) => sellSlippage(liq(r), 1000) * 100);
  const thinVolume = rows
    .filter((r) => vol24(r) >= 10_000 && vol24(r) >= 50 * Math.max(liq(r), 1))
    .sort((a, b) => vol24(b) / Math.max(liq(b), 1) - vol24(a) / Math.max(liq(a), 1));
  const cgChainDisagree = rows.filter((r) => {
    const chainMint = r.powers.some((p) => p.id === "mint");
    const chainFreeze = r.powers.some((p) => p.id === "freeze");
    const cgMint = r.cgMintAuthority === "yes" ? true : r.cgMintAuthority === "no" ? false : null;
    const cgFreeze = r.cgFreezeAuthority === "yes" ? true : r.cgFreezeAuthority === "no" ? false : null;
    return (cgMint !== null && cgMint !== chainMint) || (cgFreeze !== null && cgFreeze !== chainFreeze);
  });

  const thinSet = new Set(thinVolume.map((r) => r.mint));
  const symCount = new Map<string, number>();
  for (const r of rows) {
    const k = tickerKey(r.symbol);
    if (k) symCount.set(k, (symCount.get(k) ?? 0) + 1);
  }
  const clones = [...symCount.entries()].filter(([, k]) => k > 1).map(([symbol, mints]) => ({ symbol, mints })).sort((a, b) => b.mints - a.mints);
  const cloneTokens = clones.reduce((t, c) => t + c.mints, 0);

  const venues = [...new Set(rows.map((r) => r.dex))];
  const byVenue: VenueStat[] = venues
    .map((dex) => {
      const vr = rows.filter((r) => r.dex === dex);
      return {
        dex,
        name: dexName(dex),
        n: vr.length,
        withPowers: vr.filter((r) => holderPowers(r).length > 0).length,
        medianReserve: median(vr.map(liq)),
        medianTop10: median(vr.filter((r) => holdersValid(r) && r.holders?.top10 != null).map((r) => r.holders!.top10!)),
        medianSlip1k: median(vr.map((r) => sellSlippage(liq(r), 1000) * 100)),
      };
    })
    .sort((a, b) => b.n - a.n);

  const ghostVenues = venues
    .map((dex) => {
      const vr = rows.filter((r) => r.dex === dex);
      return { dex, name: dexName(dex), n: vr.length, thin: vr.filter((r) => thinSet.has(r.mint)).length };
    })
    .filter((v) => v.n >= 5 && v.thin / v.n >= 0.5)
    .sort((a, b) => b.thin - a.thin);
  // "Twins": a venue where many tokens share near-identical liquidity and volume (within 5% of the group median).
  const twins: Census["twins"] = [];
  for (const dex of venues) {
    const vr = rows.filter((r) => r.dex === dex && liq(r) > 100 && vol24(r) > 100);
    let best: ActiveRow[] = [];
    for (const anchor of vr) {
      const g = vr.filter((r) => Math.abs(liq(r) / liq(anchor) - 1) < 0.05 && Math.abs(vol24(r) / vol24(anchor) - 1) < 0.05);
      if (g.length > best.length) best = g;
    }
    if (best.length >= 5) {
      const ls = best.map(liq).sort((a, b) => a - b);
      twins.push({
        dex,
        name: dexName(dex),
        n: best.length,
        of: rows.filter((r) => r.dex === dex).length,
        liqLo: ls[0],
        liqHi: ls.at(-1)!,
        volMed: median(best.map(vol24)) ?? 0,
        symbols: best.map((r) => r.symbol).filter(Boolean),
      });
    }
  }
  const thinVolumeUsd = thinVolume.reduce((t, r) => t + vol24(r), 0);
  const thinHolders = median(thinVolume.filter((r) => holdersValid(r) && r.holders?.count != null).map((r) => r.holders!.count!));

  const medTop10 = median(top10s);
  const medSlip = median(slips);
  const top = powerCounts[0];
  const powersLine =
    anyPower > 0
      ? `${anyPower} of ${n} actively traded long-tail Solana tokens still give someone a power over holders. The most common: ${top.label.toLowerCase()} (${top.n}).`
      : `None of the ${n} actively traded long-tail Solana tokens in this sample give anyone a power over holders.`;
  // Lead with whichever finding is larger this snapshot.
  const headline =
    thinVolume.length >= n * 0.1
      ? `${thinVolume.length} of ${n} busy long-tail Solana tokens traded over 50 times their pool liquidity in a day: ${usd(thinVolumeUsd)} of reported volume.`
      : powersLine;

  const notes: string[] = [];
  if (headline !== powersLine) notes.push(powersLine);
  if (rwaRows.length)
    notes.push(
      `Tokenized stocks and other real-world assets (by CoinGecko category) carry these powers by design: ${rwaRows.filter((r) => holderPowers(r).length).length} of ${rwaRows.length} do, because issuers must be able to freeze, claw back or pause. Among the other ${other.length} tokens with CoinGecko category data, ${share(other.filter((r) => holderPowers(r).length).length, other.length)} keep a power, and ${mintOrFreeze} can still mint or freeze.`,
    );
  if (medTop10 !== null)
    notes.push(
      `Most of these tokens have very few holders. By CoinGecko's count the median one has ${Math.round(median(counts) ?? 0)}, and ${counts.filter((x) => x < 100).length} of ${counts.length} have fewer than 100. The top 10 addresses hold a median ${medTop10.toFixed(1)}% of supply, but those top-10 lists include pools and launchpad bonding curves, which on a young token hold most of it.${
        holdersInvalid ? ` ${holdersInvalid} tokens are left out of holder figures because CoinGecko reported a top-10 share above 100% of supply for them at snapshot time.` : ""
      }`,
    );
  if (medSlip !== null)
    notes.push(
      `Depth is thin. In the median token's most liquid pool, a $1,000 sell would lose about ${medSlip.toFixed(1)}% to price impact, and ${slips.filter((x) => x > 10).length} tokens would lose more than 10% (constant-product estimate on CoinGecko's pool reserve, fees excluded).`,
    );
  if (thinVolume.length)
    notes.push(
      `${thinVolume.length} tokens traded at least 50 times the liquidity of their most liquid pool in 24 hours, ${usd(thinVolumeUsd)} in all, for example ${thinVolume
        .slice(0, 3)
        .map((r) => `${sym(r.symbol, "unnamed")} (${usd(vol24(r))} volume on ${usd(liq(r))} of liquidity)`)
        .join(", ")}.${
        ghostVenues.length
          ? ` On ${andList(ghostVenues.map((v) => `${v.name} (${v.thin} of its ${v.n} busiest)`))}, most of the busiest pools look like this.`
          : ""
      }${
        thinHolders !== null ? ` By CoinGecko's count the median one has ${Math.round(thinHolders)} holders.` : ""
      } A pool that shallow cannot absorb real selling, so this volume says little about demand.`,
    );
  if (clones.length)
    notes.push(
      `${clones.length} tickers are used by more than one token in this sample (${cloneTokens} tokens in all), led by ${clones
        .slice(0, 3)
        .map((c) => `${sym(c.symbol)} (${c.mints} different mints)`)
        .join(", ")}. A ticker is not an identity on Solana; the mint address is.`,
    );
  for (const t of twins)
    notes.push(
      `On ${t.name}, ${t.n} of the ${t.of} busiest tokens look like copies of one another: liquidity between ${usd(t.liqLo)} and ${usd(t.liqHi)} and about ${usd(t.volMed)} of daily volume each, under names such as ${t.symbols
        .slice(0, 4)
        .map((x) => sym(x))
        .join(", ")}. Numbers that match this closely across unrelated tokens suggest one template, not independent markets.`,
    );
  if (spoofed.length) {
    const sv = [...new Set(spoofed.map((r) => dexName(r.dex)))];
    notes.push(
      `${spoofed.length} token${spoofed.length > 1 ? "s hide" : " hides"} an invisible right-to-left override character in ${spoofed.length > 1 ? "their names" : "its name"} (${andList(sv)}), so wallets and web pages show the letters reversed: ${[...spoofed]
        .sort((a, b) => Number(rendered(b.symbol) !== plain(b.symbol)) - Number(rendered(a.symbol) !== plain(a.symbol)))
        .slice(0, 3)
        .map((r) => sym(r.symbol))
        .join(", ")}. Searching for the ticker you see will not find the token, and checks that compare stored names miss it, so a name can pass for one already taken.`,
    );
  }
  if (cgChainDisagree.length)
    notes.push(
      `For ${cgChainDisagree.length} tokens, CoinGecko's mint or freeze flag differs from what the chain says right now. Fine Print shows both and treats the chain as current.`,
    );

  return {
    n,
    venues: venues.length,
    powerCounts,
    anyPower,
    rwa: { n: rwaRows.length, withPowers: rwaRows.filter((r) => holderPowers(r).length).length },
    nonRwa: { n: other.length, withPowers: other.filter((r) => holderPowers(r).length).length, mintOrFreeze },
    holdersKnown: withHolders.length,
    holdersInvalid,
    medianHolders: median(counts),
    holdersUnder100: counts.filter((x) => x < 100).length,
    holderCountKnown: counts.length,
    medianTop10: medTop10,
    top10Over50: top10s.filter((x) => x > 50).length,
    medianSlip1k: medSlip,
    slip1kOver10: slips.filter((x) => x > 10).length,
    thinVolume,
    thinVolumeUsd,
    thinMedianHolders: thinHolders,
    spoofed,
    ghostVenues,
    clones,
    cloneTokens,
    twins,
    cgChainDisagree,
    byVenue,
    headline,
    notes,
  };
}

/** Launch cohort baseline, computed from the snapshot alone. */
export function launchBaseline(s: Snapshot) {
  const rows = s.launches?.rows ?? [];
  const byDex = new Map<string, number>();
  for (const r of rows) byDex.set(r.dex, (byDex.get(r.dex) ?? 0) + 1);
  return {
    n: rows.length,
    token2022: rows.filter((r) => r.program === "spl-token-2022").length,
    withPowers: rows.filter((r) => holderPowers(r).length > 0).length,
    medianReserve: median(rows.map((r) => r.reserveUsd)),
    byDex: [...byDex.entries()].sort((a, b) => b[1] - a[1]),
  };
}
