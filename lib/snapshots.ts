import { SNAPSHOTS } from "./snapshots.generated.ts";
import type { Snapshot } from "./snapshot-types.ts";

const byTime = [...SNAPSHOTS].sort((a, b) => a.takenAt.localeCompare(b.takenAt));

/** Most recent snapshot that includes the active long-tail sample. */
export function latestCensus(): Snapshot | null {
  return [...byTime].reverse().find((s) => s.active?.rows.length) ?? null;
}

/** Every snapshot that captured a launch cohort, oldest first. */
export function cohortSnapshots(): Snapshot[] {
  return byTime.filter((s) => s.launches?.rows.length);
}

export function cohortById(id: string): Snapshot | null {
  return cohortSnapshots().find((s) => s.takenAt === id) ?? null;
}
