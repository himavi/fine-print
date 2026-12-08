// Live re-check of a launch cohort from a committed snapshot.
import { tokensMulti, type TokenLite } from "./cg.ts";
import type { Snapshot } from "./snapshot-types.ts";

export const ALIVE_LIQ = 1000; // USD of liquidity in the token's most liquid pool (both sides)
export const ALIVE_VOL = 1000; // USD of 24h volume across all the token's pools

export type CohortCheck = {
  takenAt: string;
  checkedAt: string;
  ageHours: number;
  n: number;
  listed: number;
  alive: number; // liquidity >= ALIVE_LIQ and 24h volume >= ALIVE_VOL
  liquidOnly: number; // liquidity >= ALIVE_LIQ but quiet
  graduated: number;
  gradKnown: number;
  byDex: { dex: string; n: number; alive: number; graduated: number }[];
  best: { mint: string; symbol: string; reserveUsd: number; volH24: number }[];
};

export async function checkCohort(s: Snapshot): Promise<CohortCheck | null> {
  const rows = s.launches?.rows ?? [];
  if (!rows.length) return null;
  const mints = [...new Set(rows.map((r) => r.mint))];
  const now: TokenLite[] = await tokensMulti(mints, 3600, true);
  const by = new Map(now.map((t) => [t.mint, t]));
  const depth = (t?: TokenLite) => t?.topPool?.reserveUsd ?? 0;
  const isAlive = (t?: TokenLite) => !!t && depth(t) >= ALIVE_LIQ && (t.volH24 ?? 0) >= ALIVE_VOL;
  const dexes = new Map<string, { n: number; alive: number; graduated: number }>();
  const seen = new Set<string>();
  for (const r of rows) {
    if (seen.has(r.mint)) continue;
    seen.add(r.mint);
    const t = by.get(r.mint);
    const d = dexes.get(r.dex) ?? { n: 0, alive: 0, graduated: 0 };
    d.n++;
    if (isAlive(t)) d.alive++;
    if (t?.launchpad?.completed) d.graduated++;
    dexes.set(r.dex, d);
  }
  const symbolOf = new Map(rows.map((r) => [r.mint, r.symbol]));
  const checkedAt = new Date().toISOString();
  return {
    takenAt: s.launches!.takenAt,
    checkedAt,
    ageHours: (Date.parse(checkedAt) - Date.parse(s.launches!.takenAt)) / 3.6e6,
    n: mints.length,
    listed: now.length,
    alive: now.filter(isAlive).length,
    liquidOnly: now.filter((t) => depth(t) >= ALIVE_LIQ && (t.volH24 ?? 0) < ALIVE_VOL).length,
    graduated: now.filter((t) => t.launchpad?.completed).length,
    gradKnown: now.filter((t) => t.launchpad).length,
    byDex: [...dexes.entries()].map(([dex, v]) => ({ dex, ...v })).sort((a, b) => b.n - a.n),
    best: now
      .filter(isAlive)
      .sort((a, b) => depth(b) - depth(a))
      .slice(0, 5)
      .map((t) => ({ mint: t.mint, symbol: t.symbol || symbolOf.get(t.mint) || "", reserveUsd: depth(t), volH24: t.volH24 ?? 0 })),
  };
}
