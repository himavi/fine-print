// Pure aggregation over a committed snapshot: no network calls here.
import type { ActiveRow, Snapshot } from "./snapshot-types.ts";
import { dexName, median, sellSlippage, share, usd } from "./format.ts";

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

export const isRwa = (r: ActiveRow) => r.categories.some((c) => /stock|equit|etf|rwa|real.world|tokenized|commodit|treasur/i.test(c));
export const holderPowers = <P extends { id: string }>(r: { powers: P[] }): P[] => r.powers.filter((p) => HOLDER_POWERS.includes(p.id));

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
  medianTop10: number | null;
  top10Over50: number;
  medianSlip1k: number | null;
  slip1kOver10: number;
  thinVolume: ActiveRow[]; // 24h volume at least 50x pool depth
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
    n: rows.filter((r) => r.powers.some((p) => p.id === id)).length,
  }))
    .filter((p) => p.n > 0)
    .sort((a, b) => b.n - a.n);
  const anyPower = rows.filter((r) => holderPowers(r).length > 0).length;
  const rwaRows = rows.filter(isRwa);
  const other = rows.filter((r) => !isRwa(r));
  const mintOrFreeze = other.filter((r) => r.powers.some((p) => p.id === "mint" || p.id === "freeze")).length;
  const withHolders = rows.filter((r) => r.holders?.top10 != null);
  const top10s = withHolders.map((r) => r.holders!.top10!);
  const slips = rows.filter((r) => r.reserveUsd > 0).map((r) => sellSlippage(r.reserveUsd, 1000) * 100);
  const thinVolume = rows
    .filter((r) => r.volH24 >= 10_000 && r.volH24 >= 50 * Math.max(r.reserveUsd, 1))
    .sort((a, b) => b.volH24 / Math.max(b.reserveUsd, 1) - a.volH24 / Math.max(a.reserveUsd, 1));
  const cgChainDisagree = rows.filter((r) => {
    const chainMint = r.powers.some((p) => p.id === "mint");
    const chainFreeze = r.powers.some((p) => p.id === "freeze");
    const cgMint = r.cgMintAuthority === "yes" ? true : r.cgMintAuthority === "no" ? false : null;
    const cgFreeze = r.cgFreezeAuthority === "yes" ? true : r.cgFreezeAuthority === "no" ? false : null;
    return (cgMint !== null && cgMint !== chainMint) || (cgFreeze !== null && cgFreeze !== chainFreeze);
  });

  const venues = [...new Set(rows.map((r) => r.dex))];
  const byVenue: VenueStat[] = venues
    .map((dex) => {
      const vr = rows.filter((r) => r.dex === dex);
      return {
        dex,
        name: dexName(dex),
        n: vr.length,
        withPowers: vr.filter((r) => holderPowers(r).length > 0).length,
        medianReserve: median(vr.map((r) => r.reserveUsd)),
        medianTop10: median(vr.filter((r) => r.holders?.top10 != null).map((r) => r.holders!.top10!)),
        medianSlip1k: median(vr.filter((r) => r.reserveUsd > 0).map((r) => sellSlippage(r.reserveUsd, 1000) * 100)),
      };
    })
    .sort((a, b) => b.n - a.n);

  const medTop10 = median(top10s);
  const medSlip = median(slips);
  const top = powerCounts[0];
  const headline =
    anyPower > 0
      ? `${anyPower} of ${n} actively traded long-tail Solana tokens still give someone a power over holders. The most common: ${top.label.toLowerCase()} (${top.n}).`
      : `None of the ${n} actively traded long-tail Solana tokens in this sample give anyone a power over holders.`;

  const notes: string[] = [];
  if (rwaRows.length)
    notes.push(
      `Tokenized stocks and other real-world assets carry these powers by design: ${rwaRows.filter((r) => holderPowers(r).length).length} of ${rwaRows.length} do, because issuers must be able to freeze, claw back or pause. Among the other ${other.length} tokens, ${share(other.filter((r) => holderPowers(r).length).length, other.length)} keep a power, and ${mintOrFreeze} can still mint or freeze.`,
    );
  if (medTop10 !== null)
    notes.push(
      `For the ${withHolders.length} tokens with CoinGecko holder data, the top 10 addresses hold a median ${medTop10.toFixed(0)}% of supply, and ${top10s.filter((x) => x > 50).length} tokens have more than half of supply in ten addresses. Those top-10 lists include pool and exchange accounts.`,
    );
  if (medSlip !== null)
    notes.push(
      `Depth is thin: in the median token's deepest sampled pool, a $1,000 sell would lose about ${medSlip.toFixed(1)}% to price impact (constant-product estimate, fees excluded). ${slips.filter((x) => x > 10).length} tokens would lose more than 10%.`,
    );
  if (thinVolume.length)
    notes.push(
      `${thinVolume.length} tokens traded at least 50 times their pool depth in 24 hours, for example ${thinVolume
        .slice(0, 3)
        .map((r) => `${r.symbol || "unnamed"} (${usd(r.volH24)} volume on ${usd(r.reserveUsd)} liquidity)`)
        .join(", ")}. Volume that large against so little depth is worth a second look before trusting it.`,
    );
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
    medianTop10: medTop10,
    top10Over50: top10s.filter((x) => x > 50).length,
    medianSlip1k: medSlip,
    slip1kOver10: slips.filter((x) => x > 10).length,
    thinVolume,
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
