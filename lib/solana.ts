// Minimal Solana JSON-RPC client (no SDK needed). Server-side and script use.

export const TOKEN_PROGRAM = "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA";
export const TOKEN_2022_PROGRAM = "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb";
export const SYSTEM_PROGRAM = "11111111111111111111111111111111";

export function rpcUrl() {
  return process.env.SOLANA_RPC_URL?.trim() || "https://api.mainnet-beta.solana.com";
}

export function rpcHost() {
  try {
    return new URL(rpcUrl()).host;
  } catch {
    return "custom RPC";
  }
}

const memo = new Map<string, { at: number; v: unknown }>();
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export async function rpc<T = any>(method: string, params: unknown[], ttlMs = 60_000): Promise<T> {
  const key = method + JSON.stringify(params);
  const hit = memo.get(key);
  if (hit && Date.now() - hit.at < ttlMs) return hit.v as T;
  for (let attempt = 0; ; attempt++) {
    const res = await fetch(rpcUrl(), {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ jsonrpc: "2.0", id: 1, method, params }),
      cache: "no-store",
      signal: AbortSignal.timeout(25_000),
    });
    if (res.status === 429 && attempt < 3) {
      await sleep(1200 * (attempt + 1));
      continue;
    }
    const j = await res.json().catch(() => null);
    if (!res.ok || !j || j.error) {
      if (j?.error?.code === 429 && attempt < 3) {
        await sleep(1200 * (attempt + 1));
        continue;
      }
      throw new Error(`Solana RPC ${method} failed: ${j?.error?.message ?? res.status}`);
    }
    memo.set(key, { at: Date.now(), v: j.result });
    if (memo.size > 2000) memo.delete(memo.keys().next().value!);
    return j.result as T;
  }
}

export function isAddress(s: string) {
  return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(s);
}

// ---------- mint facts ----------

export type Power = {
  id: string;
  label: string; // short name
  meaning: string; // plain-English consequence for a holder
  severity: "high" | "medium" | "low";
  holder?: string | null; // the address that holds the power
  detail?: string;
};

export type MintFacts = {
  mint: string;
  program: "spl-token" | "spl-token-2022" | "other";
  decimals: number;
  supply: number; // UI units
  mintAuthority: string | null;
  freezeAuthority: string | null;
  extensions: string[];
  powers: Power[]; // live powers someone holds over this token
};

function interpret(mint: string, parsed: any, program: string): MintFacts {
  const info = parsed?.info ?? {};
  const decimals = Number(info.decimals ?? 0);
  const supply = Number(info.supply ?? 0) / 10 ** decimals;
  const exts: any[] = info.extensions ?? [];
  const powers: Power[] = [];
  if (info.mintAuthority)
    powers.push({
      id: "mint",
      label: "Supply can grow",
      meaning: "A mint authority is still set, so new tokens can be created at any time, diluting every holder.",
      severity: "high",
      holder: info.mintAuthority,
    });
  if (info.freezeAuthority)
    powers.push({
      id: "freeze",
      label: "Accounts can be frozen",
      meaning: "A freeze authority is still set, so any holder's token account can be frozen and left unable to sell or move.",
      severity: "high",
      holder: info.freezeAuthority,
    });
  for (const e of exts) {
    const s = e.state ?? {};
    switch (e.extension) {
      case "permanentDelegate":
        if (s.delegate)
          powers.push({
            id: "permanentDelegate",
            label: "Issuer can move anyone's tokens",
            meaning: "Token-2022 permanent delegate: one address can transfer or burn tokens out of any holder's account without their signature.",
            severity: "high",
            holder: s.delegate,
          });
        break;
      case "transferHook":
        if (s.programId)
          powers.push({
            id: "transferHook",
            label: "Custom code runs on every transfer",
            meaning: "A transfer-hook program is attached. It runs on each transfer and can make transfers (including sells) fail.",
            severity: "high",
            holder: s.authority ?? null,
            detail: `hook program ${s.programId}`,
          });
        else if (s.authority)
          powers.push({
            id: "transferHookSlot",
            label: "Transfer hook can be switched on",
            meaning: "No hook program is set today, but an authority can attach one later.",
            severity: "medium",
            holder: s.authority,
          });
        break;
      case "pausableConfig":
        if (s.authority)
          powers.push({
            id: "pausable",
            label: "Transfers can be paused",
            meaning: "A pause authority can stop all transfers, mints and burns for every holder at once.",
            severity: "high",
            holder: s.authority,
            detail: s.paused ? "currently paused" : undefined,
          });
        break;
      case "defaultAccountState":
        if (s.accountState === "frozen")
          powers.push({
            id: "defaultFrozen",
            label: "New accounts start frozen",
            meaning: "Every new token account starts frozen until the issuer thaws it, so a buyer may not be able to move tokens.",
            severity: "high",
          });
        break;
      case "transferFeeConfig": {
        const newer = s.newerTransferFee ?? {};
        const bps = Number(newer.transferFeeBasisPoints ?? 0);
        if (bps > 0 || s.transferFeeConfigAuthority)
          powers.push({
            id: "transferFee",
            label: bps > 0 ? `${(bps / 100).toFixed(2)}% fee on every transfer` : "Transfer fee can be switched on",
            meaning:
              bps > 0
                ? `Each transfer pays a ${(bps / 100).toFixed(2)}% fee to the issuer.${s.transferFeeConfigAuthority ? " The fee authority can change it." : ""}`
                : "The fee is 0% today, but a fee authority can raise it.",
            severity: bps > 0 ? "medium" : "low",
            holder: s.transferFeeConfigAuthority ?? null,
          });
        break;
      }
      case "nonTransferable":
        powers.push({
          id: "nonTransferable",
          label: "Cannot be transferred",
          meaning: "The token is soulbound: holders cannot send or sell it.",
          severity: "high",
        });
        break;
      case "mintCloseAuthority":
        if (s.closeAuthority)
          powers.push({
            id: "mintClose",
            label: "Mint can be closed",
            meaning: "A close authority can close the mint account once supply is zero.",
            severity: "low",
            holder: s.closeAuthority,
          });
        break;
      case "confidentialTransferMint":
        powers.push({
          id: "confidential",
          label: "Hidden transfer amounts possible",
          meaning: "Confidential transfers are enabled, so some balances and transfer amounts can be encrypted.",
          severity: "low",
          holder: s.authority ?? null,
        });
        break;
      case "scaledUiAmountConfig":
        powers.push({
          id: "scaledUi",
          label: "Displayed balance has a multiplier",
          meaning: "Wallets show balances scaled by an issuer-set multiplier (used for stock splits and dividends).",
          severity: "low",
          holder: s.authority ?? null,
        });
        break;
      case "tokenMetadata":
        if (s.updateAuthority)
          powers.push({
            id: "metadataMutable",
            label: "Name and image can change",
            meaning: "The on-mint metadata has an update authority, so name, symbol and image can be changed later.",
            severity: "low",
            holder: s.updateAuthority,
          });
        break;
    }
  }
  return {
    mint,
    program: program === "spl-token" || program === "spl-token-2022" ? program : "other",
    decimals,
    supply,
    mintAuthority: info.mintAuthority ?? null,
    freezeAuthority: info.freezeAuthority ?? null,
    extensions: exts.map((e) => e.extension),
    powers,
  };
}

/** Reads up to 100 mints per RPC call. Missing or non-mint accounts are skipped. */
export async function mintFacts(mints: string[]): Promise<Map<string, MintFacts>> {
  const out = new Map<string, MintFacts>();
  const uniq = [...new Set(mints)];
  for (let i = 0; i < uniq.length; i += 100) {
    const chunk = uniq.slice(i, i + 100);
    const r = await rpc<{ value: any[] }>("getMultipleAccounts", [chunk, { encoding: "jsonParsed" }], 120_000);
    r.value.forEach((acc, k) => {
      const parsed = acc?.data?.parsed;
      if (!parsed || parsed.type !== "mint") return;
      out.set(chunk[k], interpret(chunk[k], parsed, acc.data.program));
    });
  }
  return out;
}

/** Live balance of `owner` in `mint`, summed over that owner's token accounts. */
export async function ownerBalance(owner: string, mint: string): Promise<number> {
  const r = await rpc<{ value: any[] }>("getTokenAccountsByOwner", [owner, { mint }, { encoding: "jsonParsed" }]);
  return r.value.reduce((s, a) => s + Number(a.account.data.parsed.info.tokenAmount.uiAmount ?? 0), 0);
}

export type Holding = { mint: string; amount: number; program: string };

export async function walletHoldings(owner: string): Promise<Holding[]> {
  const out = new Map<string, Holding>();
  for (const programId of [TOKEN_PROGRAM, TOKEN_2022_PROGRAM]) {
    const r = await rpc<{ value: any[] }>("getTokenAccountsByOwner", [owner, { programId }, { encoding: "jsonParsed" }]);
    for (const a of r.value) {
      const info = a.account.data.parsed.info;
      const amt = Number(info.tokenAmount.uiAmount ?? 0);
      if (amt <= 0) continue;
      const prev = out.get(info.mint);
      out.set(info.mint, { mint: info.mint, amount: (prev?.amount ?? 0) + amt, program: a.account.data.program });
    }
  }
  return [...out.values()];
}

// Known program owners, used to tell pool/escrow accounts from ordinary wallets.
export const KNOWN_PROGRAMS: Record<string, string> = {
  "6EF8rrecthR5Dkzon8Nwu78hRvfCKubJ14M5uBEwF6P": "Pump.fun bonding curve",
  pAMMBay6oceH9fJKBRHGP5D4bD4sWpmSwMn52FMfXEA: "PumpSwap",
  "675kPX9MHTjS2zt1qfr1NYHuzeLXfQM9H24wFSUt1Mp8": "Raydium AMM",
  CAMMCzo5YL8w4VFF8KVHrK22GGUsp5VTaW7grrKgrWqK: "Raydium CLMM",
  CPMMoo8L3F4NbTegBCKVNunggL7H1ZpdTHKxQB5qKP1C: "Raydium CPMM",
  LanMV9sAd7wArD4vJFi2qDdfnVhFxYSUg6eADduJ3uj: "Raydium LaunchLab",
  whirLbMiicVdio4qvUfM5KAg6Ct8VwpYzGff3uctyCc: "Orca Whirlpools",
  LBUZKhRxPF3XUpBCjp4YzTKgLccjZhTSDM9YuVaPwxo: "Meteora DLMM",
  cpamdpZCGKUy5JxQXB4dcpGPiikHawvSWAd6mEn1sGG: "Meteora DAMM v2",
  Eo7WjKq67rjJQSZxS6z3YkapzY3eMj6Xy8X5EQVn5UaB: "Meteora pools",
  dbcij3LWUppWqq96dh6gJWwBifmcGfLSB5D4DuSMaqN: "Meteora DBC",
  [TOKEN_PROGRAM]: "Token program",
  [TOKEN_2022_PROGRAM]: "Token-2022 program",
};

/** For each address, the program that owns the account (System Program = ordinary wallet). */
export async function accountOwners(addresses: string[]): Promise<Map<string, { owner: string | null; executable: boolean }>> {
  const out = new Map<string, { owner: string | null; executable: boolean }>();
  for (let i = 0; i < addresses.length; i += 100) {
    const chunk = addresses.slice(i, i + 100);
    const r = await rpc<{ value: any[] }>("getMultipleAccounts", [
      chunk,
      { encoding: "base64", dataSlice: { offset: 0, length: 0 } },
    ]);
    r.value.forEach((acc, k) => out.set(chunk[k], { owner: acc?.owner ?? null, executable: !!acc?.executable }));
  }
  return out;
}

// ---------- address shape ----------

const B58 = "123456789ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnopqrstuvwxyz";

function base58Bytes(s: string): Uint8Array | null {
  let n = 0n;
  for (const ch of s) {
    const v = B58.indexOf(ch);
    if (v < 0) return null;
    n = n * 58n + BigInt(v);
  }
  const out: number[] = [];
  while (n > 0n) {
    out.unshift(Number(n & 0xffn));
    n >>= 8n;
  }
  for (const ch of s) {
    if (ch !== "1") break;
    out.unshift(0);
  }
  return Uint8Array.from(out);
}

const P = 2n ** 255n - 19n;
const mod = (a: bigint) => ((a % P) + P) % P;
function pow(b: bigint, e: bigint) {
  let r = 1n;
  b = mod(b);
  while (e > 0n) {
    if (e & 1n) r = mod(r * b);
    b = mod(b * b);
    e >>= 1n;
  }
  return r;
}
const D = mod(-121665n * pow(121666n, P - 2n));
const SQRT_M1 = pow(2n, (P - 1n) / 4n);

/**
 * True when a 32-byte address is a point on the ed25519 curve, i.e. it can have a private key (a wallet).
 * Program-derived addresses (pool and vault authorities) are off the curve by construction.
 * Same test as @solana/web3.js PublicKey.isOnCurve, written out to avoid a dependency.
 */
export function isOnCurve(address: string): boolean | null {
  const b = base58Bytes(address);
  if (!b || b.length !== 32) return null;
  let y = 0n;
  for (let i = 31; i >= 0; i--) y = (y << 8n) | BigInt(i === 31 ? b[i] & 0x7f : b[i]);
  const sign = (b[31] & 0x80) !== 0;
  if (y >= P) return false;
  const y2 = mod(y * y);
  const u = mod(y2 - 1n);
  const v = mod(D * y2 + 1n);
  const v3 = mod(v * v * v);
  let x = mod(u * v3 * pow(u * v3 * v3 * v, (P - 5n) / 8n));
  const vx2 = mod(v * x * x);
  if (vx2 === u) {
    // x is a root
  } else if (vx2 === mod(-u)) {
    x = mod(x * SQRT_M1);
  } else return false;
  if (x === 0n && sign) return false;
  return true;
}
