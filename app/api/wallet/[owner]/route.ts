import { tokensMulti, type TokenLite } from "@/lib/cg";
import { isAddress, mintFacts, walletHoldings } from "@/lib/solana";
import { HOLDER_POWERS } from "@/lib/census";

// Reads a wallet's SPL and Token-2022 balances from Solana, prices them with CoinGecko,
// and returns the powers each token's issuer still holds. Read-only: nothing is signed.
export async function GET(_req: Request, { params }: { params: Promise<{ owner: string }> }) {
  const { owner } = await params;
  if (!isAddress(owner)) return Response.json({ error: "That is not a Solana address." }, { status: 400 });
  let holdings;
  try {
    holdings = await walletHoldings(owner);
  } catch (e) {
    return Response.json({ error: `Could not read the wallet from Solana: ${(e as Error).message}` }, { status: 502 });
  }
  // Skip dust-heavy wallets beyond 120 tokens to stay inside API limits.
  const mints = holdings.slice(0, 120).map((h) => h.mint);
  let pricingError: string | null = null;
  const [facts, prices] = await Promise.all([
    mintFacts(mints).catch(() => new Map()),
    tokensMulti(mints, 600).catch((e: Error) => {
      pricingError = e.message;
      return [] as TokenLite[];
    }),
  ]);
  const priceBy = new Map(prices.map((p) => [p.mint, p]));
  const rows = holdings.slice(0, 120).map((h) => {
    const p = priceBy.get(h.mint);
    const f = facts.get(h.mint);
    const powers = (f?.powers ?? []).filter((x: { id: string }) => HOLDER_POWERS.includes(x.id));
    return {
      mint: h.mint,
      amount: h.amount,
      symbol: p?.symbol ?? null,
      name: p?.name ?? null,
      image: p?.image ?? null,
      priceUsd: p?.priceUsd ?? null,
      valueUsd: p?.priceUsd != null ? p.priceUsd * h.amount : null,
      liquidityUsd: p?.totalReserveUsd ?? null,
      tracked: pricingError ? null : !!p,
      powers: powers.map((x: { id: string; label: string; severity: string }) => ({ id: x.id, label: x.label, severity: x.severity })),
    };
  });
  rows.sort((a, b) => (b.valueUsd ?? -1) - (a.valueUsd ?? -1));
  return Response.json({ owner, checkedAt: new Date().toISOString(), total: holdings.length, pricingError, rows });
}
