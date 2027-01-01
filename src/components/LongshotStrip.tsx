import Link from "next/link";
import { getPicksFeed } from "@/lib/picks";
import { getLongshotEntries, longshotTally } from "@/lib/longshot";
import { RECORD_FLIPPED, inCurrentEpoch } from "@/lib/record-epoch";

/**
 * Longshot Ledger strip (2026-11-02, suggestion #37): today's longshot
 * plus the running public tally — cashed count, biggest hit, record at
 * flat 1u. The ledger is deliberately separate from the main record:
 * these are labeled lottery tickets, and their numbers never mix with
 * the card's. Renders nothing until the first longshot is published.
 *
 * Showcase gate (owner decision 2026-12-13): the HOMEPAGE instance
 * passes `showcaseGate` and renders only while the ledger is above
 * floor — at least 1 win AND units > −2. At 0-7, −7.00u it was
 * pulled from the homepage until it earns its way back (first win
 * or units above −2 auto-returns it; no code change needed). The
 * /picks instance (via MarketingPaywall) is ungated: the tier stays
 * published there, in the brief, and in the public ledger regardless.
 * Kill line: at n=20 graded, ROI ≤ −25% → propose tearing the
 * feature down to the owner (see challenger-registry/backlog).
 */
export default async function LongshotStrip({
  showcaseGate = false,
}: {
  showcaseGate?: boolean;
} = {}) {
  let today: { game: string; play: string; price: string } | null = null;
  try {
    const feed = await getPicksFeed();
    if (feed?.longshot) {
      today = {
        game: feed.longshot.game,
        play: feed.longshot.play,
        price: feed.longshot.price,
      };
    }
  } catch {
    today = null;
  }

  const entries = await getLongshotEntries().catch(() => []);
  // Current epoch only: the 2026 Longshot ledger archives Jan 1, 2027
  // and the showcase floor re-applies on 2027 longshots alone.
  const tally = longshotTally(entries.filter((e) => inCurrentEpoch(e.date)));

  if (!today && tally.played === 0) return null;

  if (showcaseGate && (tally.wins < 1 || tally.units <= -2)) {
    // Below floor (#111, 2026-12-15): muted transparency line instead
    // of vanishing silently — same honesty as the floor itself.
    return (
      <p className="mb-8 text-xs text-muted">
        🎯 Longshot ledger: {tally.wins}-{tally.losses}
        {tally.pushes > 0 ? `-${tally.pushes}` : ""},{" "}
        {tally.units >= 0 ? "+" : ""}
        {tally.units.toFixed(2)}u — below showcase floor ·{" "}
        <Link href="/track-record" className="underline hover:text-gold">
          full record →
        </Link>
      </p>
    );
  }

  return (
    <div className="mb-8 rounded-lg border border-gold/30 bg-black/40 px-4 py-4 sm:px-6">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <p className="text-[10px] sm:text-[11px] font-bold uppercase tracking-[0.2em] text-gold">
          🎯 Longshot Ledger
        </p>
        {tally.played > 0 && (
          <p className="text-xs text-muted">
            {tally.cashed} cashed · {tally.wins}-{tally.losses}
            {tally.pushes > 0 ? `-${tally.pushes}` : ""}{" "}
            {RECORD_FLIPPED ? "in 2027" : "all-time"} ·{" "}
            {tally.units >= 0 ? "+" : ""}
            {tally.units.toFixed(2)}u
            {tally.biggest !== null ? ` · biggest +${tally.biggest}` : ""}
          </p>
        )}
      </div>
      {today ? (
        <p className="mt-2 text-sm sm:text-base">
          <span className="text-muted">Today&apos;s shot:</span>{" "}
          <strong>{today.play}</strong>{" "}
          <span className="text-gold font-bold">{today.price}</span>{" "}
          <span className="text-muted">— {today.game}</span>
        </p>
      ) : (
        <p className="mt-2 text-sm text-muted">
          No longshot today — the ledger only fires when a +300 shot earns it.
        </p>
      )}
      <p className="mt-1 text-[11px] text-muted">
        One high-variance play a day at +300 or longer, tracked on its own —
        never counted in the main record.
      </p>
    </div>
  );
}
