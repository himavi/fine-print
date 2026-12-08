// Builds the per-token "fine print" report: CoinGecko onchain data + live Solana RPC reads.
import { CgError, cgMode, poolOhlcv, tokenInfo, tokenPools, topHolders, type Pool, type TokenInfo } from "./cg.ts";
import { KNOWN_PROGRAMS, SYSTEM_PROGRAM, accountOwners, isOnCurve, mintFacts, ownerBalance, type MintFacts, type Power } from "./solana.ts";
import { hasBidi, plain, poolName, rendered, sellSlippage, usd } from "./format.ts";

export type Source = "Solana RPC" | "CoinGecko API" | "CoinGecko API + Solana RPC";

export type Clause = {
  id: string;
  title: string;
  status: "clear" | "read" | "unknown";
  finding: string;
  detail?: string[];
  source: Source;
};

export type HolderRow = { rank: number; address: string; pct: number | null; kind: string; label: string | null };

/** Holder kinds that are people (or at least keypairs), as opposed to pools, curves, vaults and other programs. */
export const WALLET_KINDS = new Set(["wallet", "wallet (no SOL)", "creator wallet"]);

export type Report = {
  mint: string;
  generatedAt: string;
  cgMode: string;
  info: TokenInfo | null;
  pools: Pool[];
  facts: MintFacts | null;
  ohlcv: { t: number; c: number; v: number }[];
  ohlcvPool: Pool | null;
  holders: HolderRow[] | null;
  devLive: { owner: string; amount: number; pct: number | null } | null;
  clauses: Clause[];
  errors: string[];
  notListed: string[]; // sources that answered "not found" (404): an answer, not an outage
};

const lossText = (p: number) => (p < 0.1 ? "less than 0.1%" : p >= 99.95 ? "over 99.9%" : `${p.toFixed(1)}%`);

const S_RPC: Source = "Solana RPC";
const S_CG: Source = "CoinGecko API";
const S_BOTH: Source = "CoinGecko API + Solana RPC";

function powerClause(id: string, title: string, facts: MintFacts | null, cgFlag: string | null | undefined, noMint = false): Clause {
  if (!facts)
    return {
      id,
      title,
      status: cgFlag === "yes" ? "read" : cgFlag === "no" ? "clear" : "unknown",
      finding:
        cgFlag === "yes"
          ? "CoinGecko reports this authority is still set."
          : cgFlag === "no"
            ? "CoinGecko reports this authority is revoked."
            : noMint
              ? "Solana has no token mint at this address."
              : "Could not read the mint account.",
      source: S_CG,
    };
  const p = facts.powers.find((x) => x.id === id);
  const chain = !!p;
  const cg = cgFlag === "yes" ? true : cgFlag === "no" ? false : null;
  const disagree = cg !== null && cg !== chain;
  const detail: string[] = [];
  if (p?.holder) detail.push(`Held by ${p.holder}`);
  if (disagree) detail.push(`CoinGecko's flag says "${cgFlag}". The chain read above is current and takes precedence.`);
  return {
    id,
    title,
    status: chain ? "read" : "clear",
    finding: chain ? p!.meaning : id === "mint" ? "Revoked on chain. Supply is fixed." : "Revoked on chain. No one can freeze holder accounts.",
    detail,
    source: cg !== null ? S_BOTH : S_RPC,
  };
}

export async function buildReport(mint: string): Promise<Report> {
  const errors: string[] = [];
  const notListed: string[] = [];
  const soft = async <T>(label: string, p: Promise<T>): Promise<T | null> => {
    try {
      return await p;
    } catch (e) {
      // A 404 from CoinGecko means "not listed", which is an answer, not an outage.
      if (e instanceof CgError && e.status === 404) notListed.push(label);
      else errors.push(`${label}: ${(e as Error).message}`);
      return null;
    }
  };

  const [info, pools, factsMap] = await Promise.all([
    soft("CoinGecko token info", tokenInfo(mint)),
    soft("CoinGecko pools", tokenPools(mint)),
    soft("Solana mint account", mintFacts([mint])),
  ]);
  const facts = factsMap?.get(mint) ?? null;
  const poolList = (pools ?? []).slice().sort((a, b) => b.reserveUsd - a.reserveUsd);
  const deepest = poolList[0] ?? null;

  const [ohlcvRaw, devAmount, top] = await Promise.all([
    deepest ? soft("CoinGecko OHLCV", poolOhlcv(deepest.address, "hour", 168, mint)) : Promise.resolve(null),
    info?.developer ? soft("Solana developer balance", ownerBalance(info.developer, mint)) : Promise.resolve(null),
    soft("CoinGecko top holders", topHolders(mint, 20)),
  ]);

  // Label top holders as wallets or program-owned accounts (pools, bonding curves, escrows).
  let holders: HolderRow[] | null = null;
  if (top?.length) {
    const owners = await soft("Solana holder owners", accountOwners(top.map((h) => h.address)));
    const poolAddrs = new Set(poolList.map((p) => p.address));
    holders = top.map((h) => {
      const o = owners?.get(h.address);
      let kind = "wallet";
      if (poolAddrs.has(h.address)) kind = "pool";
      else if (info?.developer && h.address === info.developer) kind = "creator wallet";
      else if (o?.owner && o.owner !== SYSTEM_PROGRAM) kind = KNOWN_PROGRAMS[o.owner] ?? "program account";
      else if (!o) kind = "unknown";
      else {
        // System-owned or no account at all. A key on the ed25519 curve is a wallet; an off-curve address is
        // program-derived (a pool or vault authority), even when it holds SOL.
        const on = isOnCurve(h.address);
        kind = on === false ? "program-derived address" : on === null ? "unknown" : o.owner ? "wallet" : "wallet (no SOL)";
      }
      return { rank: h.rank, address: h.address, pct: h.pct, kind, label: h.label };
    });
  }

  const clauses: Clause[] = [];
  // A right-to-left override hidden in the name makes wallets show the letters reversed.
  if (info && (hasBidi(info.symbol) || hasBidi(info.name))) {
    clauses.push({
      id: "name",
      title: "Is the name what it seems?",
      status: "read",
      finding: `No. The ticker hides an invisible right-to-left override character, so wallets show "${rendered(info.symbol)}" while the stored characters are "${plain(info.symbol)}". Searching for the ticker you see will not find it, and the name can pass for another token. Trust the mint address.`,
      detail: [`Name as shown: ${rendered(info.name)}. Stored: ${plain(info.name)}.`],
      source: S_CG,
    });
  }
  const noMint = factsMap !== null && !facts; // the chain answered, and there is no mint here
  clauses.push(powerClause("mint", "Can more be minted?", facts, info?.mintAuthority, noMint));
  clauses.push(powerClause("freeze", "Can my tokens be frozen?", facts, info?.freezeAuthority, noMint));

  // Token-2022 powers.
  if (facts) {
    const extra = facts.powers.filter((p) => p.id !== "mint" && p.id !== "freeze");
    const heavy = extra.filter((p) => p.severity !== "low");
    const light = extra.filter((p) => p.severity === "low");
    clauses.push({
      id: "program",
      title: "What else can the issuer do?",
      status: heavy.length ? "read" : "clear",
      finding:
        facts.program === "spl-token"
          ? "Classic SPL token. It has no Token-2022 extensions, so mint and freeze are the only issuer powers."
          : heavy.length
            ? heavy.map((p: Power) => `${p.label}. ${p.meaning}`).join(" ")
            : `Token-2022 token with ${facts.extensions.length ? facts.extensions.join(", ") : "no extensions"}. None of them lets anyone touch holder balances or block transfers.`,
      detail: [
        ...heavy.filter((p) => p.holder || p.detail).map((p) => `${p.label}: ${[p.holder && `held by ${p.holder}`, p.detail].filter(Boolean).join(", ")}`),
        ...light.map((p) => `${p.label}. ${p.meaning}`),
      ],
      source: S_RPC,
    });
  }

  // Holder concentration.
  if (info?.holders?.top10 != null) {
    const h = info.holders;
    const detail = [
      `Holders: ${h.count?.toLocaleString("en-US") ?? "n/a"}. Top 10 hold ${h.top10!.toFixed(1)}%, ranks 11 to 20 ${h.p11to20?.toFixed(1) ?? "n/a"}%, ranks 21 to 40 ${h.p21to40?.toFixed(1) ?? "n/a"}%, everyone else ${h.rest?.toFixed(1) ?? "n/a"}%.`,
    ];
    let finding = `The 10 largest addresses hold ${h.top10!.toFixed(1)}% of supply. That count includes pools and exchange accounts.`;
    if (holders) {
      const wallets = holders.filter((x) => WALLET_KINDS.has(x.kind)).slice(0, 10);
      const walletPct = wallets.reduce((s, x) => s + (x.pct ?? 0), 0);
      const sum = (f: (k: string) => boolean) => holders!.filter((x) => f(x.kind)).reduce((s, x) => s + (x.pct ?? 0), 0);
      const pdaPct = sum((k) => k === "program-derived address");
      const programPct = sum((k) => !WALLET_KINDS.has(k) && k !== "unknown" && k !== "program-derived address");
      const unknownPct = sum((k) => k === "unknown");
      finding = `The 10 largest wallets hold ${walletPct.toFixed(1)}% of supply. In the top 20, pools and other program accounts hold another ${programPct.toFixed(1)}%${
        pdaPct >= 0.1 ? `, and program-derived addresses (multisig vaults, locks or pool authorities, not a single key) ${pdaPct.toFixed(1)}%` : ""
      }.${unknownPct >= 0.1 ? ` ${unknownPct.toFixed(1)}% sits in addresses Fine Print could not classify.` : ""}`;
      detail.push("Each top-20 address was classified on Solana: by its owner program, and for plain or missing accounts by whether the address is on the ed25519 curve (a wallet key) or program-derived (controlled by a program).");
    }
    clauses.push({
      id: "holders",
      title: "Who holds it?",
      status: h.top10! > 50 ? "read" : "clear",
      finding,
      detail,
      source: holders ? S_BOTH : S_CG,
    });
  } else {
    clauses.push({
      id: "holders",
      title: "Who holds it?",
      status: "unknown",
      finding: info
        ? "CoinGecko has no holder distribution for this token yet."
        : notListed.includes("CoinGecko token info")
          ? "CoinGecko does not list this token, so there is no holder data."
          : "CoinGecko did not answer for holder data this time. Reload in a minute.",
      source: S_CG,
    });
  }

  // Developer wallet.
  if (info?.developer) {
    const live = devAmount !== null && facts ? (devAmount / Math.max(facts.supply, 1e-12)) * 100 : null;
    clauses.push({
      id: "developer",
      title: "Does the creator still hold a bag?",
      status: (live ?? info.developerPct ?? 0) > 5 ? "read" : "clear",
      finding:
        live !== null
          ? `The creator wallet holds ${live < 0.01 && live > 0 ? "<0.01" : live.toFixed(2)}% of supply right now${info.developerPct != null ? ` (CoinGecko last saw ${info.developerPct.toFixed(2)}%)` : ""}.`
          : `CoinGecko reports the creator wallet holds ${info.developerPct?.toFixed(2) ?? "an unknown share"}% of supply.`,
      detail: [`Creator wallet: ${info.developer}`],
      source: live !== null ? S_BOTH : S_CG,
    });
  }

  // Exit depth.
  if (poolList.length) {
    const total = poolList.reduce((s, p) => s + p.reserveUsd, 0);
    // fdv_usd describes a pool's base token, so only trust it from pools where this token is the base.
    const fdv = poolList.find((p) => p.baseMint === mint)?.fdvUsd ?? null;
    const slips = [100, 1000, 10000].map((s) => ({ s, loss: sellSlippage(deepest!.reserveUsd, s) * 100 }));
    const liqToFdv = fdv ? (total / fdv) * 100 : null;
    clauses.push({
      id: "depth",
      title: "How much can actually be sold?",
      status: slips[1].loss > 10 ? "read" : "clear",
      finding: `${usd(total)} of liquidity across ${poolList.length} pool${poolList.length > 1 ? "s" : ""}${liqToFdv !== null ? `, ${liqToFdv < 0.1 ? "<0.1" : liqToFdv.toFixed(1)}% of the ${usd(fdv)} fully diluted value` : ""}. A $1,000 sell into the deepest pool would lose ${slips[1].loss >= 99.95 ? "almost all of it (over 99.9%)" : `about ${lossText(slips[1].loss)}`} to price impact.`,
      detail: [
        `Estimated price impact in the deepest pool (${poolName(deepest!.name)}): ${slips.map((x) => `${usd(x.s)} sell ${lossText(x.loss)}`).join(", ")}. Constant-product estimate, fees excluded; concentrated pools can differ.`,
        ...(deepest!.lockedLiquidityPct != null ? [`CoinGecko reports ${deepest!.lockedLiquidityPct.toFixed(0)}% of this pool's liquidity is locked.`] : []),
      ],
      source: S_CG,
    });
    const p24 = poolList.reduce((s, p) => s + p.volH24, 0);
    const buyers = poolList.reduce((s, p) => s + p.buyersH24, 0);
    const sellers = poolList.reduce((s, p) => s + p.sellersH24, 0);
    const turnover = total > 0 ? p24 / total : null;
    const thin = p24 >= 10_000 && (turnover === null || turnover >= 50);
    const turnoverText =
      turnover === null ? ", with no measurable liquidity" : turnover >= 1000
          ? ", more than 1,000 times its liquidity"
          : turnover < 0.1
            ? ", less than a tenth of its liquidity"
            : `, ${turnover.toFixed(turnover < 10 ? 1 : 0)} times its liquidity`;
    clauses.push({
      id: "activity",
      title: "Is anyone trading it?",
      status: p24 < 1000 || thin ? "read" : "clear",
      finding: `${usd(p24)} traded in the last 24 hours by ${buyers.toLocaleString("en-US")} buyers and ${sellers.toLocaleString("en-US")} sellers${turnoverText}.${
        thin ? " Volume this large against so little liquidity says little about real demand: no one could sell size into it." : p24 < 1000 ? " Almost no one is trading it." : ""
      }`,
      detail: deepest!.launchpad && !deepest!.launchpad.completed && deepest!.launchpad.graduationPct != null
        ? [`Still on a launchpad bonding curve, ${deepest!.launchpad.graduationPct.toFixed(0)}% of the way to graduating to an open pool.`]
        : [],
      source: S_CG,
    });
  }

  if (info?.gtScore != null) {
    const d = info.gtScoreDetails ?? {};
    clauses.push({
      id: "gtscore",
      title: "What does CoinGecko's own score say?",
      status: info.gtScore < 50 ? "read" : "clear",
      finding: `GeckoTerminal score ${info.gtScore.toFixed(0)} out of 100.`,
      detail: [Object.entries(d).map(([k, v]) => `${k} ${Number(v).toFixed(0)}`).join(", ")],
      source: S_CG,
    });
  }

  return {
    mint,
    generatedAt: new Date().toISOString(),
    cgMode: cgMode(),
    info,
    pools: poolList,
    facts,
    ohlcv: (ohlcvRaw ?? []).map((x) => ({ t: x.t, c: x.c, v: x.v })),
    ohlcvPool: deepest,
    holders,
    devLive: info?.developer && devAmount !== null ? { owner: info.developer, amount: devAmount, pct: facts ? (devAmount / Math.max(facts.supply, 1e-12)) * 100 : null } : null,
    clauses,
    errors,
    notListed,
  };
}
