import { cohortSnapshots } from "@/lib/snapshots";
import { checkCohort } from "@/lib/cohort";

// Re-checks every committed launch cohort against CoinGecko right now.
// CoinGecko responses are cached for an hour by the fetch layer, so this stays cheap.
export async function GET() {
  const out = [];
  for (const s of cohortSnapshots()) {
    try {
      out.push({ ok: true as const, check: await checkCohort(s) });
    } catch (e) {
      out.push({ ok: false as const, takenAt: s.launches!.takenAt, error: (e as Error).message });
    }
  }
  return Response.json({ checkedAt: new Date().toISOString(), cohorts: out });
}
