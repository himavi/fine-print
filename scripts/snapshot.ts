// Takes a census snapshot of the Solana long tail and writes it to data/snapshots/.
//
//   npm run snapshot                      # full snapshot (launch cohort + active long tail)
//   npm run snapshot -- --launches-only   # just a new launch cohort (fast)
//   npm run snapshot -- --import-new-pools raw.json --taken-at 2026-12-07T23:54:30Z
//        # turn a saved raw /new_pools response list into a launch-cohort snapshot
//
// Keyless it takes ~20 min (the public API allows a few calls a minute). With the
// hackathon Analyst key (COINGECKO_API_KEY, plan pro) it takes about a minute.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { cg, cgMode, setCgPacing, cgCallCount, toPool, tokenInfo, tokensMulti, type Pool } from "../lib/cg.ts";
import { mintFacts, rpcHost, type MintFacts } from "../lib/solana.ts";
import type { Snapshot, LaunchRow, ActiveRow, PowerRef } from "../lib/snapshot-types.ts";

const ROOT = join(import.meta.dirname, "..");
const SNAP_DIR = join(ROOT, "data", "snapshots");
mkdirSync(SNAP_DIR, { recursive: true });

const args = process.argv.slice(2);
const flag = (f: string) => args.includes(f);
const opt = (f: string) => {
  const i = args.indexOf(f);
  return i >= 0 ? args[i + 1] : undefined;
};

const mode = cgMode();
setCgPacing(
  mode === "public"
    ? { minGapMs: 6500, retries: 12, retryWaitMs: 12000, verbose: true }
    : mode === "demo"
      ? { minGapMs: 2100, retries: 5, retryWaitMs: 5000 }
      : { minGapMs: 150, retries: 5, retryWaitMs: 3000 },
);
const log = (...a: unknown[]) => console.log(new Date().toISOString().slice(11, 19), ...a);

// Majors that are not "long tail": SOL, stablecoins, liquid-staked SOL, wrapped BTC/ETH.
const MAJORS = new Set([
  "So11111111111111111111111111111111111111112",
  "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v",
  "Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB",
  "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo",
  "USD1ttGY1N17NEEHLmELoaybftRBUSErhqYiQzvEmuB",
  "USDSwr9ApdHk5bvJKMjzff41FfuX8bSxdKcR81vTwcA",
  "2u1tszSeqZ3qBWF3uNGPFc8TzMk2tdiwknnRMWGWjGWH",
  "HzwqbKZw8HxMN6bF2yFZNrht3c2iXXzpKcFu7uBEDKtr",
  "mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So",
  "J1toso1uCk3RLmjorhTtrVwY9HJ7X8V9yYac6Y7kGCPn",
  "bSo13r4TkiE4KumL71LsHTPpL2euBYLFx6h9HP3piy1",
  "jupSoLaHXQiZZTSfEWMTRRgpnyFm8f6sZdosWBjx93v",
  "5oVNBeEEQvYi1cX3ir8Dx5n1P7pdxydbGF2X4TxVusJm",
  "cbbtcf3aa214zXHbiAZQwf4122FBYbraNdFqgw4iMij",
  "3NZ9JMVBmGAqocybic2c7LQCJScmgsAZ6vQqTDzcqmJh",
  "7vfCXTUXx5WJV5JADk17DUJ4ksgau7utNKj4b963voxs",
  "zBTCug3er3tLyffELcvDNrKkCymbPWysGcWihESYfLg",
]);
const LONG_TAIL_FDV_CAP = 1_000_000_000;

// Venues sampled for the active long tail: the busiest pools on each.
const ACTIVE_DEXES = [
  "raydium",
  "raydium-clmm",
  "orca",
  "meteora",
  "meteora-damm-v2",
  "pumpswap",
  "pump-fun",
  "raydium-launchlab",
  "meteora-dbc",
  "letsbonk-fun",
  "bags-fm",
  "fluxbeam",
];

type Included = Map<string, { symbol: string; name: string; image: string | null }>;
function includedTokens(j: any): Included {
  const m: Included = new Map();
  for (const t of j.included ?? []) {
    if (t.type !== "token") continue;
    const a = t.attributes ?? {};
    m.set(a.address, {
      symbol: a.symbol ?? "",
      name: a.name ?? "",
      image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    });
  }
  return m;
}

const powersOf = (f?: MintFacts): PowerRef[] => (f ? f.powers.map((p) => ({ id: p.id, severity: p.severity })) : []);

function launchRows(all: Pool[], inc: Included, facts: Map<string, MintFacts>): LaunchRow[] {
  // Pages shift while new pools arrive, so the same pool can appear twice.
  const pools = [...new Map(all.map((p) => [p.address, p])).values()];
  return pools.map((p) => {
    const t = inc.get(p.baseMint);
    const f = facts.get(p.baseMint);
    return {
      pool: p.address,
      mint: p.baseMint,
      symbol: t?.symbol ?? "",
      name: t?.name ?? "",
      dex: p.dex,
      createdAt: p.createdAt,
      reserveUsd: p.reserveUsd,
      fdvUsd: p.fdvUsd,
      volH24: p.volH24,
      txH24: p.txH24,
      program: f?.program ?? null,
      powers: powersOf(f),
    };
  });
}

async function launches(pages: number) {
  const pools: Pool[] = [];
  const inc: Included = new Map();
  for (let page = 1; page <= pages; page++) {
    const j = await cg(`/networks/solana/new_pools?page=${page}&include=base_token`, { revalidate: 0 });
    pools.push(...(j.data ?? []).map(toPool));
    for (const [k, v] of includedTokens(j)) inc.set(k, v);
    log(`new_pools page ${page}: ${pools.length} pools`);
  }
  const facts = await mintFacts(pools.map((p) => p.baseMint));
  const created = pools.map((p) => p.createdAt).filter(Boolean).sort() as string[];
  return {
    takenAt: new Date().toISOString(),
    windowFrom: created[0] ?? null,
    windowTo: created.at(-1) ?? null,
    mintFactsAt: new Date().toISOString(),
    rows: launchRows(pools, inc, facts),
  };
}

async function active(infoLimit: number) {
  const byMint = new Map<string, Pool>();
  const inc: Included = new Map();
  const pages = mode === "public" ? 1 : 2;
  const dexesOk: string[] = [];
  for (const dex of ACTIVE_DEXES) {
    for (let page = 1; page <= pages; page++) {
      try {
        const j = await cg(`/networks/solana/dexes/${dex}/pools?page=${page}&sort=h24_volume_usd_desc&include=base_token`, {
          revalidate: 0,
        });
        for (const [k, v] of includedTokens(j)) inc.set(k, v);
        for (const p of (j.data ?? []).map(toPool) as Pool[]) {
          if (MAJORS.has(p.baseMint)) continue;
          const prev = byMint.get(p.baseMint);
          if (!prev || p.reserveUsd > prev.reserveUsd) byMint.set(p.baseMint, p);
        }
        if (page === 1) dexesOk.push(dex);
        log(`${dex} p${page}: ${byMint.size} tokens so far`);
      } catch (e) {
        log(`${dex} p${page}: skipped (${(e as Error).message})`);
        break;
      }
    }
  }
  let pools = [...byMint.values()].filter((p) => p.fdvUsd === null || p.fdvUsd < LONG_TAIL_FDV_CAP);
  // Drop stablecoin look-alikes that slipped through the list.
  pools = pools.filter((p) => {
    const t = inc.get(p.baseMint);
    const usdish = /usd|eur/i.test(t?.symbol ?? "") && p.priceUsd !== null && p.priceUsd > 0.97 && p.priceUsd < 1.03;
    return !usdish;
  });
  pools.sort((a, b) => b.volH24 - a.volH24);
  const facts = await mintFacts(pools.map((p) => p.baseMint));
  const rows: ActiveRow[] = [];
  let i = 0;
  for (const p of pools) {
    const t = inc.get(p.baseMint);
    const f = facts.get(p.baseMint);
    let info = null;
    if (i < infoLimit) {
      try {
        info = await tokenInfo(p.baseMint);
      } catch (e) {
        log(`info ${p.baseMint}: ${(e as Error).message}`);
      }
      i++;
      if (i % 20 === 0) log(`token info ${i}/${Math.min(infoLimit, pools.length)}`);
    }
    rows.push({
      mint: p.baseMint,
      symbol: t?.symbol ?? info?.symbol ?? "",
      name: t?.name ?? info?.name ?? "",
      image: t?.image ?? info?.image ?? null,
      dex: p.dex,
      pool: p.address,
      poolCreatedAt: p.createdAt,
      reserveUsd: p.reserveUsd,
      fdvUsd: p.fdvUsd,
      volH24: p.volH24,
      txH24: p.txH24,
      program: f?.program ?? null,
      extensions: f?.extensions ?? [],
      powers: powersOf(f),
      holders: info?.holders ? { count: info.holders.count, top10: info.holders.top10 } : null,
      categories: info?.categories ?? [],
      coingeckoId: info?.coingeckoId ?? null,
      gtScore: info?.gtScore ?? null,
      devPct: info?.developerPct ?? null,
      cgMintAuthority: info?.mintAuthority ?? null,
      cgFreezeAuthority: info?.freezeAuthority ?? null,
    });
  }
  const totalsAt = await addTotals(rows);
  return {
    takenAt: new Date().toISOString(),
    totalsAt,
    method: `Busiest pools by 24h volume on ${dexesOk.length} Solana venues (${pages} page${pages > 1 ? "s" : ""} each), deduplicated by token, keeping each token's deepest sampled pool; SOL, stablecoins, liquid-staked SOL, wrapped BTC/ETH and tokens with FDV of $1B or more removed.`,
    dexes: dexesOk,
    rows,
  };
}

/** Adds each token's most liquid pool and its 24h volume across all pools (the census sample only sees one pool per token). */
async function addTotals(rows: ActiveRow[]) {
  const totals = await tokensMulti(rows.map((r) => r.mint), 0, true);
  const by = new Map(totals.map((t) => [t.mint, t]));
  for (const r of rows) {
    const t = by.get(r.mint);
    r.totalReserveUsd = t?.totalReserveUsd ?? null;
    r.tokenVolH24 = t?.volH24 ?? null;
    r.deepestPool = t?.topPool?.address ?? null;
    r.deepestReserveUsd = t?.topPool?.reserveUsd ?? null;
  }
  log(`token totals for ${by.size} of ${rows.length} tokens`);
  return new Date().toISOString();
}

function writeSnapshot(s: Snapshot, file?: string) {
  const stamp = s.takenAt.replace(/[:.]/g, "-").slice(0, 19) + "Z";
  file ??= join(SNAP_DIR, `${stamp}.json`);
  writeFileSync(file, JSON.stringify(s));
  // Regenerate the static import list the app uses (keeps Vercel builds file-system free).
  const files = readdirSync(SNAP_DIR)
    .filter((f) => f.endsWith(".json"))
    .sort();
  const lines = [
    "// Generated by scripts/snapshot.ts. Do not edit by hand.",
    'import type { Snapshot } from "./snapshot-types.ts";',
    ...files.map((f, i) => `import s${i} from "../data/snapshots/${f}";`),
    `export const SNAPSHOTS = [${files.map((_, i) => `s${i}`).join(", ")}] as unknown as Snapshot[];`,
    "",
  ];
  writeFileSync(join(ROOT, "lib", "snapshots.generated.ts"), lines.join("\n"));
  log(`wrote ${file} (${cgCallCount()} CoinGecko calls, mode ${mode})`);
}

async function main() {
  const enrich = opt("--add-totals");
  if (enrich) {
    // Backfill token-level totals into an existing snapshot; the time they were read is stored as active.totalsAt.
    const s: Snapshot = JSON.parse(readFileSync(enrich, "utf8"));
    if (!s.active) throw new Error("snapshot has no active sample");
    s.active.totalsAt = await addTotals(s.active.rows);
    writeSnapshot(s, enrich);
    return;
  }
  const importFile = opt("--import-new-pools");
  if (importFile) {
    const takenAt = opt("--taken-at");
    if (!takenAt) throw new Error("--taken-at is required with --import-new-pools");
    const pages: any[] = JSON.parse(readFileSync(importFile, "utf8"));
    const pools: Pool[] = pages.flatMap((j) => (j.data ?? []).map(toPool));
    const inc: Included = new Map();
    for (const j of pages) for (const [k, v] of includedTokens(j)) inc.set(k, v);
    const facts = await mintFacts(pools.map((p) => p.baseMint));
    const created = pools.map((p) => p.createdAt).filter(Boolean).sort() as string[];
    writeSnapshot({
      version: 1,
      takenAt,
      cgMode: "public",
      rpcHost: rpcHost(),
      note: "Launch cohort imported from a raw /new_pools capture; mint authorities were read at mintFactsAt.",
      launches: {
        takenAt,
        windowFrom: created[0] ?? null,
        windowTo: created.at(-1) ?? null,
        mintFactsAt: new Date().toISOString(),
        rows: launchRows(pools, inc, facts),
      },
      active: null,
    });
    return;
  }

  log(`CoinGecko mode: ${mode}; RPC: ${rpcHost()}`);
  const l = await launches(10);
  const a = flag("--launches-only") ? null : await active(mode === "public" ? Number(opt("--info-limit") ?? 140) : 1000);
  writeSnapshot({
    version: 1,
    takenAt: new Date().toISOString(),
    cgMode: mode,
    rpcHost: rpcHost(),
    launches: l,
    active: a,
  });
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
