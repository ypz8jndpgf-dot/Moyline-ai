/**
 * Record epoch — the single source for which picks count as the CURRENT
 * MoyLine record (owner decision Dec 17, 2026; announced Dec 18, 2026).
 *
 * 2026 was the learning year: its record (Oct 16–Dec 31, 2026) is archived
 * permanently and publicly, never erased. From Jan 1, 2027 the current
 * record grades from zero: every homepage/record/ticker/strip computation
 * filters to picks dated on/after RECORD_START, and showcase floors
 * re-apply on that data alone. The Leans ledger, Longshot ledger, and
 * paper bankroll archive/reset on the same boundary (owner decision
 * Dec 18, 2026). Internal research shadows do NOT reset.
 *
 * FLIP PROCEDURE (Jan 1, 2027, after the 06:30 ET grader has graded
 * Dec 31 into the 2026 record and tie-out has passed — never before):
 * change RECORD_START below to "2027-01-01", run the pre-deploy review
 * gate, deploy, then do the data ops in the reset runbook (track-record
 * totals/startDate/note, paper bankroll snapshot + reset). Until that
 * one-line change ships, RECORD_FLIPPED is false and every surface
 * renders exactly as it did in 2026 — this module is dormant prep.
 */
export const RECORD_START = "2027-01-01";

/** The archived 2026 baseline, frozen once Dec 31, 2026 is graded. */
export const ARCHIVE_2026 = {
  start: "2026-10-16",
  end: "2026-12-31",
  label: "2026 archive",
  rangeLabel: "Oct 16–Dec 31, 2026",
} as const;

/** True once RECORD_START has been flipped to the 2027 epoch. */
export const RECORD_FLIPPED = RECORD_START >= "2027-01-01";

/** Label for the current record wherever a surface names it. */
export const CURRENT_RECORD_LABEL = RECORD_FLIPPED
  ? "2027 record"
  : "All-time";

/** Picks/entries that count toward the current record. */
export function inCurrentEpoch(date: string): boolean {
  return date >= RECORD_START;
}

/** Picks/entries inside the archived 2026 baseline. */
export function inArchive2026(date: string): boolean {
  return date >= ARCHIVE_2026.start && date <= ARCHIVE_2026.end;
}
