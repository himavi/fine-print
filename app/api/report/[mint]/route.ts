import { buildReport } from "@/lib/report";
import { isAddress } from "@/lib/solana";

// JSON version of a token's fine print, for embeds and other tools.
export async function GET(_req: Request, { params }: { params: Promise<{ mint: string }> }) {
  const { mint } = await params;
  if (!isAddress(mint)) return Response.json({ error: "Not a Solana address" }, { status: 400 });
  const r = await buildReport(mint);
  return Response.json(r, {
    headers: { "access-control-allow-origin": "*", "cache-control": "public, s-maxage=300, stale-while-revalidate=900" },
  });
}
