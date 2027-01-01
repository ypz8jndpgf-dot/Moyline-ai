import Link from "next/link";
import { getPicksFeed } from "@/lib/picks";
import { getLeansEntries, leansTally } from "@/lib/leans";
import LiveScore from "@/components/LiveScore";
import { RECORD_FLIPPED, inCurrentEpoch } from "@/lib/record-epoch";

/**
 * Leans strip (2026-12-06, epoch E11): today's top lean plus the
 * tier's own running record. Leans are the day's strongest sub-bar
 * plays, published under their own label and graded in their own
 * Leans Ledger — deliberately separate from the main record, exactly
 * like the Longshot Ledger. Renders nothing until the first lean is
 * published or the first lean grades.
 *
 * Showcase gate (owner decision 2026-12-12): the HOMEPAGE instance
 * passes `showcaseGate` and renders only while the tier clears the
 * showcase floors — ≥15 decisions AND (win% ≥55% OR units > 0).
 * At 10-11, −0.01u it failed both prongs and was pulled from the
 * homepage until back above floor. The /picks instance (via
 * MarketingPaywall) is ungated: the tier stays published there, in
 * the brief, and at /api/leans regardless.
 */
export default async function LeansStrip({
  showcaseGate = false,
}: {
  showcaseGate?: boolean;
} = {}) {
  let top: { game: string; play: string; price: string } | null = null;
  let count = 0;
  let emptyGrid = false;
  try {
    const feed = await getPicksFeed();
    const leans =
      feed?.leans && feed.leans.length > 0
        ? feed.leans
        : feed?.bestLean
          ? [feed.bestLean]
          : [];
    count = leans.length;
    emptyGrid = (feed?.picks?.length ?? 0) === 0;
    if (leans[0]) {
      top = {
        game: leans[0].game,
        play: leans[0].play,
        price: leans[0].price,
      };
    }
  } catch {
    top = null;
  }

  const entries = await getLeansEntries().catch(() => []);
  // Current epoch only: the 2026 Leans ledger archives Jan 1, 2027 and
  // the showcase floor re-applies on 2027 leans alone.
  const tally = leansTally(entries.filter((e) => inCurrentEpoch(e.date)));

  if (!top && tally.played === 0) return null;

  if (showcaseGate) {
    const decisions = tally.wins + tally.losses;
    const winPct = decisions > 0 ? tally.wins / decisions : 0;
    if (decisions < 15 || (winPct < 0.55 && tally.units <= 0)) {
      // Below floor (#111, 2026-12-15): muted transparency line instead
      // of vanishing silently — same honesty as the floor itself.
      return (
        <p className="mb-8 text-xs text-muted">
          📌 Leans ledger: {tally.wins}-{tally.losses}
          {tally.pushes > 0 ? `-${tally.pushes}` : ""},{" "}
          {tally.units >= 0 ? "+" : ""}
          {tally.units.toFixed(2)}u — below showcase floor ·{" "}
          <Link href="/track-record#leans" className="underline hover:text-gold">
            full record →
          </Link>
        </p>
      );
    }
  }

  return (
    <div className="mb-8 rounded-lg border border-gold/30 bg-black/40 px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
          📌 The Leans
        </p>
        {tally.played > 0 && (
          <p className="text-xs text-muted">
            <Link href="/track-record#leans" className="underline hover:text-gold">
              {tally.wins}-{tally.losses}
              {tally.pushes > 0 ? `-${tally.pushes}` : ""}{" "}
              {RECORD_FLIPPED ? "in 2027" : "all-time"} ·{" "}
              {tally.units >= 0 ? "+" : ""}
              {tally.units.toFixed(2)}u
            </Link>
          </p>
        )}
      </div>
      {top ? (
        <>
          <p className="mt-2 text-sm sm:text-base">
            <span className="text-muted">
              {emptyGrid
                ? "⭐ Play of the Day (Best Lean):"
                : "Today's Best Lean:"}
            </span>{" "}
            <strong>{top.play}</strong>{" "}
            <span className="text-gold font-bold">{top.price}</span>{" "}
            <span className="text-muted">— {top.game}</span>
            {count > 1 && (
              <span className="text-muted">
                {" "}
                · +{count - 1} more lean{count > 2 ? "s" : ""} on the card
              </span>
            )}
          </p>
          {/* Live score + Won/Lost marker (#108), display only — the
              morning grader's Leans Ledger grade stays authoritative.
              /api/live-scores is member-gated, so signed-out visitors
              simply see no scoreline here. */}
          <div className="mt-1">
            <LiveScore game={top.game} play={top.play} />
          </div>
        </>
      ) : (
        <p className="mt-2 text-sm text-muted">
          No leans today — nothing even leaned hard enough to publish.
        </p>
      )}
      <p className="mt-1 text-[11px] text-muted">
        {emptyGrid && top
          ? "No grid play cleared the gates, so the Best Lean headlines — still lean-tier, graded in Leans only, never the main record."
          : "Sub-bar leans, published under their own label and graded in their own record — never counted in the main record."}
      </p>
    </div>
  );
}
