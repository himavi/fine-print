// Shape of a committed census snapshot (data/snapshots/*.json).
// Every number in a snapshot was fetched at `takenAt`; nothing is estimated or back-filled.

export type PowerRef = { id: string; severity: "high" | "medium" | "low" };

export type LaunchRow = {
  pool: string;
  mint: string;
  symbol: string;
  name: string;
  dex: string;
  createdAt: string | null;
  reserveUsd: number;
  fdvUsd: number | null;
  volH24: number;
  txH24: number;
  program: string | null;
  powers: PowerRef[];
};

export type ActiveRow = {
  mint: string;
  symbol: string;
  name: string;
  image: string | null;
  dex: string; // venue of the deepest pool in the sample
  pool: string;
  poolCreatedAt: string | null;
  reserveUsd: number;
  fdvUsd: number | null;
  volH24: number;
  txH24: number;
  program: string | null;
  extensions: string[];
  powers: PowerRef[];
  holders: { count: number | null; top10: number | null } | null;
  categories: string[];
  coingeckoId: string | null;
  gtScore: number | null;
  devPct: number | null;
  cgMintAuthority: string | null; // CoinGecko's own yes/no reading, kept to compare with the chain
  cgFreezeAuthority: string | null;
  // Token-level totals across every pool CoinGecko tracks (from /tokens/multi), read at active.totalsAt.
  totalReserveUsd?: number | null;
  tokenVolH24?: number | null;
};

export type Snapshot = {
  version: 1;
  takenAt: string;
  cgMode: string;
  rpcHost: string;
  note?: string;
  launches: {
    takenAt: string;
    windowFrom: string | null;
    windowTo: string | null;
    mintFactsAt: string;
    rows: LaunchRow[];
  } | null;
  active: {
    takenAt: string;
    method: string;
    dexes: string[];
    totalsAt?: string;
    rows: ActiveRow[];
  } | null;
};
