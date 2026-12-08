// CoinGecko onchain API client (server-side only; the key never reaches the browser).
//
// Modes, picked from env:
//   COINGECKO_API_KEY + COINGECKO_API_PLAN=pro  -> https://pro-api.coingecko.com/api/v3/onchain  (hackathon Analyst key)
//   COINGECKO_API_KEY + COINGECKO_API_PLAN=demo -> https://api.coingecko.com/api/v3/onchain      (free Demo key)
//   no key                                      -> https://api.geckoterminal.com/api/v2          (CoinGecko's keyless onchain API)
// All three return the same JSON:API shapes for the endpoints used here.

export type CgMode = "pro" | "demo" | "public";

export function cgMode(): CgMode {
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (!key) return "public";
  return process.env.COINGECKO_API_PLAN?.trim().toLowerCase() === "demo" ? "demo" : "pro";
}

function base(mode: CgMode) {
  if (mode === "pro") return "https://pro-api.coingecko.com/api/v3/onchain";
  if (mode === "demo") return "https://api.coingecko.com/api/v3/onchain";
  return "https://api.geckoterminal.com/api/v2";
}

export class CgError extends Error {
  status: number;
  path: string;
  constructor(status: number, path: string) {
    super(`CoinGecko API ${status} on ${path}`);
    this.status = status;
    this.path = path;
  }
}

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// Optional pacing for batch scripts (the keyless API allows only a handful of calls per minute).
const pacing = { minGapMs: 0, retries: -1, retryWaitMs: -1, last: 0, calls: 0, verbose: false };
export function setCgPacing(p: { minGapMs?: number; retries?: number; retryWaitMs?: number; verbose?: boolean }) {
  Object.assign(pacing, p);
}
export function cgCallCount() {
  return pacing.calls;
}

/** GET an onchain path such as `/networks/solana/new_pools`. */
export async function cg<T = any>(
  path: string,
  opts: { revalidate?: number; retries?: number; retryWaitMs?: number } = {},
): Promise<T> {
  const mode = cgMode();
  const headers: Record<string, string> = { accept: "application/json" };
  const key = process.env.COINGECKO_API_KEY?.trim();
  if (mode === "pro") headers["x-cg-pro-api-key"] = key!;
  if (mode === "demo") headers["x-cg-demo-api-key"] = key!;
  const retries = pacing.retries >= 0 ? pacing.retries : opts.retries ?? (mode === "public" ? 2 : 1);
  const wait = pacing.retryWaitMs >= 0 ? pacing.retryWaitMs : opts.retryWaitMs ?? (mode === "public" ? 4000 : 1500);
  for (let attempt = 0; ; attempt++) {
    if (pacing.minGapMs) {
      const gap = pacing.last + pacing.minGapMs - Date.now();
      if (gap > 0) await sleep(gap);
      pacing.last = Date.now();
    }
    pacing.calls++;
    let res: Response;
    try {
      res = await fetch(base(mode) + path, {
        headers,
        signal: AbortSignal.timeout(20_000),
        // Next.js data cache: identical calls within the window are served from cache.
        next: { revalidate: opts.revalidate ?? 300 },
      } as RequestInit);
    } catch (e) {
      // Timeout or network error: retry like a 5xx.
      if (attempt < retries) {
        if (pacing.verbose) console.error(`  retry ${attempt + 1} after network error on ${path.slice(0, 100)}: ${(e as Error).message}`);
        await sleep(wait);
        continue;
      }
      throw new CgError(0, path);
    }
    if (res.ok) return (await res.json()) as T;
    if ((res.status === 429 || res.status >= 500) && attempt < retries) {
      if (pacing.verbose) console.error(`  retry ${attempt + 1} after ${res.status} on ${path.slice(0, 100)}`);
      await sleep(Math.min(wait * (attempt + 1), 60_000));
      continue;
    }
    throw new CgError(res.status, path);
  }
}

// ---------- typed helpers ----------

export type Pool = {
  address: string;
  name: string;
  dex: string;
  baseMint: string;
  quoteMint: string;
  createdAt: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  mcapUsd: number | null;
  reserveUsd: number;
  volH24: number;
  volH1: number;
  txH1: number;
  txH24: number;
  buyersH24: number;
  sellersH24: number;
  changeH24: number | null;
  lockedLiquidityPct: number | null;
  launchpad: { graduationPct: number | null; completed: boolean; migratedTo: string | null } | null;
};

const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === "") return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const idTail = (id?: string) => (id ? id.slice(id.indexOf("_") + 1) : "");

export function toPool(d: any): Pool {
  const a = d.attributes ?? {};
  const tx = a.transactions ?? {};
  const lp = a.launchpad_details;
  return {
    address: a.address,
    name: a.name,
    dex: d.relationships?.dex?.data?.id ?? "",
    baseMint: idTail(d.relationships?.base_token?.data?.id),
    quoteMint: idTail(d.relationships?.quote_token?.data?.id),
    createdAt: a.pool_created_at ?? null,
    // On /tokens/{mint}/pools, token_price_usd is the queried token's price even when it is the quote side.
    priceUsd: num(a.token_price_usd) ?? num(a.base_token_price_usd),
    fdvUsd: num(a.fdv_usd),
    mcapUsd: num(a.market_cap_usd),
    reserveUsd: num(a.reserve_in_usd) ?? 0,
    volH24: num(a.volume_usd?.h24) ?? 0,
    volH1: num(a.volume_usd?.h1) ?? 0,
    txH1: (tx.h1?.buys ?? 0) + (tx.h1?.sells ?? 0),
    txH24: (tx.h24?.buys ?? 0) + (tx.h24?.sells ?? 0),
    buyersH24: tx.h24?.buyers ?? 0,
    sellersH24: tx.h24?.sellers ?? 0,
    changeH24: num(a.price_change_percentage?.h24),
    lockedLiquidityPct: num(a.locked_liquidity_percentage),
    launchpad: lp
      ? {
          graduationPct: num(lp.graduation_percentage),
          completed: !!lp.completed,
          migratedTo: lp.migrated_destination_pool_address ?? null,
        }
      : null,
  };
}

export type TokenInfo = {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  coingeckoId: string | null;
  categories: string[];
  gtScore: number | null;
  gtScoreDetails: Record<string, number> | null;
  holders: {
    count: number | null;
    top10: number | null;
    p11to20: number | null;
    p21to40: number | null;
    rest: number | null;
    updated: string | null;
  } | null;
  mintAuthority: string | null; // CoinGecko's own "yes"/"no"
  freezeAuthority: string | null;
  isHoneypot: string | null;
  developer: string | null;
  developerPct: number | null;
  twitter: string | null;
  websites: string[];
};

export async function tokenInfo(mint: string): Promise<TokenInfo> {
  const j = await cg(`/networks/solana/tokens/${mint}/info`, { revalidate: 900 });
  const a = j.data?.attributes ?? {};
  const h = a.holders;
  const dp = h?.distribution_percentage ?? {};
  return {
    mint,
    name: a.name ?? "",
    symbol: a.symbol ?? "",
    image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
    coingeckoId: a.coingecko_coin_id ?? null,
    categories: a.categories ?? [],
    gtScore: num(a.gt_score),
    gtScoreDetails: a.gt_score_details ?? null,
    holders: h
      ? {
          count: num(h.count),
          top10: num(dp.top_10),
          p11to20: num(dp["11_20"] ?? dp["11_30"]),
          p21to40: num(dp["21_40"] ?? dp["31_50"]),
          rest: num(dp.rest),
          updated: h.last_updated ?? null,
        }
      : null,
    mintAuthority: a.mint_authority ?? null,
    freezeAuthority: a.freeze_authority ?? null,
    isHoneypot: a.is_honeypot ?? null,
    developer: a.developer_address ?? null,
    developerPct: num(a.developer_holding_percentage),
    twitter: a.twitter_handle ?? null,
    websites: a.websites ?? [],
  };
}

export async function tokenPools(mint: string): Promise<Pool[]> {
  const j = await cg(`/networks/solana/tokens/${mint}/pools?page=1`, { revalidate: 300 });
  return (j.data ?? []).map(toPool);
}

export async function pool(address: string): Promise<Pool> {
  const j = await cg(`/networks/solana/pools/${address}`, { revalidate: 300 });
  return toPool(j.data);
}

/** Up to 30 addresses per call; chunks automatically. */
export async function poolsMulti(addresses: string[], revalidate = 1800): Promise<Pool[]> {
  const out: Pool[] = [];
  for (let i = 0; i < addresses.length; i += 30) {
    const chunk = addresses.slice(i, i + 30);
    const j = await cg(`/networks/solana/pools/multi/${chunk.join(",")}`, { revalidate });
    out.push(...(j.data ?? []).map(toPool));
  }
  return out;
}

export type TokenLite = {
  mint: string;
  name: string;
  symbol: string;
  image: string | null;
  priceUsd: number | null;
  fdvUsd: number | null;
  totalReserveUsd: number | null;
  volH24: number | null;
  launchpad: { graduationPct: number | null; completed: boolean } | null;
  // The token's most liquid pool, with that pool's reserve (both sides), when include=top_pools was requested.
  topPool: { address: string; reserveUsd: number } | null;
};

export async function tokensMulti(mints: string[], revalidate = 600, withTopPool = false): Promise<TokenLite[]> {
  const out: TokenLite[] = [];
  for (let i = 0; i < mints.length; i += 30) {
    const chunk = mints.slice(i, i + 30);
    const j = await cg(`/networks/solana/tokens/multi/${chunk.join(",")}${withTopPool ? "?include=top_pools" : ""}`, { revalidate });
    const poolReserve = new Map<string, number>();
    for (const p of j.included ?? []) if (p.type === "pool") poolReserve.set(p.id, num(p.attributes?.reserve_in_usd) ?? 0);
    for (const d of j.data ?? []) {
      const a = d.attributes ?? {};
      const tp = d.relationships?.top_pools?.data?.[0]?.id as string | undefined;
      out.push({
        mint: a.address,
        name: a.name,
        symbol: a.symbol,
        image: a.image_url && a.image_url !== "missing.png" ? a.image_url : null,
        priceUsd: num(a.price_usd),
        fdvUsd: num(a.fdv_usd),
        // Per CoinGecko docs: the requested token's side only, summed across its pools (not both sides of each pair).
        totalReserveUsd: num(a.total_reserve_in_usd),
        volH24: num(a.volume_usd?.h24),
        launchpad: a.launchpad_details
          ? { graduationPct: num(a.launchpad_details.graduation_percentage), completed: !!a.launchpad_details.completed }
          : null,
        topPool: tp && poolReserve.has(tp) ? { address: idTail(tp), reserveUsd: poolReserve.get(tp)! } : null,
      });
    }
  }
  return out;
}

export async function poolOhlcv(address: string, timeframe: "hour" | "day" = "hour", limit = 72, token = "base") {
  const j = await cg(`/networks/solana/pools/${address}/ohlcv/${timeframe}?limit=${limit}&currency=usd&token=${token}`, {
    revalidate: 600,
  });
  const list: number[][] = j.data?.attributes?.ohlcv_list ?? [];
  // API returns newest first.
  return list
    .map(([t, o, h, l, c, v]) => ({ t, o, h, l, c, v }))
    .sort((a, b) => a.t - b.t);
}

export type Holder = { rank: number; address: string; label: string | null; pct: number | null; valueUsd: number | null };

/** Analyst plan and above. Returns null on any other plan or on error. */
export async function topHolders(mint: string, n = 20): Promise<Holder[] | null> {
  if (cgMode() !== "pro") return null;
  try {
    const j = await cg(`/networks/solana/tokens/${mint}/top_holders?holders=${n}`, { revalidate: 1800 });
    const hs: any[] = j.data?.attributes?.holders ?? [];
    return hs.map((h) => ({
      rank: Number(h.rank),
      address: h.address,
      label: h.label ?? null,
      pct: num(h.percentage),
      valueUsd: num(h.value),
    }));
  } catch {
    return null;
  }
}

export function attributionUrl() {
  return "https://www.coingecko.com/en/api?utm_source=fine-print&utm_medium=referral";
}
