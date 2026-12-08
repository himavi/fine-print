// Smoke test: proves the configured CoinGecko key and Solana RPC both answer.
//   npm run check
import { cg, cgMode, tokenInfo, topHolders } from "../lib/cg.ts";
import { mintFacts, rpc, rpcHost } from "../lib/solana.ts";

const JUP = "JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN";
const PYUSD = "2b1kV6DkPAnxd5ixfnxCpjxmKwqjjaYmCZfHsFu24GXo";
let failed = 0;

async function step(name: string, fn: () => Promise<string>) {
  try {
    console.log(`ok    ${name}: ${await fn()}`);
  } catch (e) {
    failed++;
    console.log(`FAIL  ${name}: ${(e as Error).message}`);
  }
}

const mode = cgMode();
console.log(`CoinGecko mode: ${mode}${mode === "public" ? " (no COINGECKO_API_KEY set, using the keyless API)" : ""}`);
console.log(`Solana RPC: ${rpcHost()}`);

await step("CoinGecko token info (JUP)", async () => {
  const i = await tokenInfo(JUP);
  return `${i.symbol}, ${i.holders?.count ?? "?"} holders, top 10 hold ${i.holders?.top10 ?? "?"}%`;
});
await step("CoinGecko new pools", async () => {
  const j = await cg("/networks/solana/new_pools?page=1", { revalidate: 0 });
  return `${j.data.length} pools, newest created ${j.data[0]?.attributes?.pool_created_at}`;
});
if (mode === "pro") {
  await step("CoinGecko top holders (Analyst plan)", async () => {
    const h = await topHolders(JUP, 5);
    if (!h) throw new Error("no data (is the key an Analyst/pro key? set COINGECKO_API_PLAN=pro)");
    return `${h.length} holders, #1 holds ${h[0]?.pct}%`;
  });
}
await step("Solana RPC slot", async () => `slot ${await rpc<number>("getSlot", [])}`);
await step("Solana mint account (PYUSD)", async () => {
  const f = (await mintFacts([PYUSD])).get(PYUSD);
  if (!f) throw new Error("mint not found");
  return `${f.program}, powers: ${f.powers.map((p) => p.id).join(", ")}`;
});

process.exit(failed ? 1 : 0);
