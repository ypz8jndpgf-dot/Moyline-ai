import Link from "next/link";
import { RECORD_FLIPPED, ARCHIVE_2026 } from "@/lib/record-epoch";

/**
 * Optimization #114 (announced Dec 18, 2026): the Jan 1, 2027 record
 * reset, stated in advance so the flip is a kept promise, not a
 * surprise. Copy-only — this notice does not change any record
 * computation. The flip itself happens Jan 1, after Dec 31, 2026
 * games are graded into the 2026 record.
 */
export default function RecordResetNotice({
  variant = "homepage",
}: {
  variant?: "homepage" | "record";
}) {
  if (RECORD_FLIPPED) {
    return (
      <div className="rounded-lg border border-gold/40 bg-gold/5 px-4 py-4 text-left">
        <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
          Announced Dec 18, 2026 · In effect since Jan 1, 2027
        </p>
        <p className="font-bold text-paper mt-1">
          2026 stays on the record. 2027 started fresh.
        </p>
        <p className="text-sm text-muted mt-1 leading-relaxed">
          2026 was our learning year. Its full record ({ARCHIVE_2026.rangeLabel})
          — every pick, losers included, plus the 2026 Leans ledger,
          Longshot ledger, and paper bankroll — is archived permanently
          below, nothing deleted or rewritten. The current record grades
          from Jan 1, 2027. Our internal research shadows kept accruing
          across the boundary — the evidence program did not reset.
        </p>
        {variant === "homepage" && (
          <p className="text-sm mt-2">
            <Link
              href="/track-record#archive-2026"
              className="text-gold font-bold hover:text-goldsoft transition-colors"
            >
              See the 2026 archive →
            </Link>
          </p>
        )}
      </div>
    );
  }
  return (
    <div className="rounded-lg border border-gold/40 bg-gold/5 px-4 py-4 text-left">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
        Announced Dec 18, 2026 · Takes effect Jan 1, 2027
      </p>
      <p className="font-bold text-paper mt-1">
        2026 stays on the record. 2027 starts fresh.
      </p>
      <p className="text-sm text-muted mt-1 leading-relaxed">
        2026 was our learning year: the system changed underneath the
        record, so the record no longer describes the product we run
        today. On <span className="text-paper font-bold">Jan 1, 2027</span>,
        grading starts over for the current system. The full 2026 record
        (Oct 16–Dec 31, 2026) is archived here permanently — every pick,
        losers included, nothing deleted or rewritten. Dec 31 games are
        graded into 2026 before the flip, so the archived year is
        complete. The Leans ledger, the Longshot ledger, and the paper
        bankroll archive with it and start fresh in 2027 — their 2026
        results stay in the archive too. Our internal research shadows
        keep accruing across the
        boundary — the evidence program does not reset.
      </p>
      {variant === "homepage" && (
        <p className="text-sm mt-2">
          <Link
            href="/track-record"
            className="text-gold font-bold hover:text-goldsoft transition-colors"
          >
            See the full record →
          </Link>
        </p>
      )}
    </div>
  );
}
