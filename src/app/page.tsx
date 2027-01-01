import Link from "next/link";
import { getOdds, getOpenings, getQuotaRemaining } from "@/lib/odds";
import { buildBoard } from "@/lib/board";
import OddsBoard from "@/components/OddsBoard";
import FeaturedPlays from "@/components/FeaturedPlays";
import ProofStrip from "@/components/ProofStrip";
import CapabilityTicker from "@/components/CapabilityTicker";
import ReceiptsStrip from "@/components/ReceiptsStrip";
import FeaturedRecord from "@/components/FeaturedRecord";
import RecentResults from "@/components/RecentResults";
import GoldenRun from "@/components/GoldenRun";
import TrackHighlights from "@/components/TrackHighlights";
import TrackTicker from "@/components/TrackTicker";
import { getTrendCards, getRecalBetsAnalyzed } from "@/lib/records";
import { RECORD_FLIPPED } from "@/lib/record-epoch";
import PromoVideo from "@/components/PromoVideo";
import LongshotStrip from "@/components/LongshotStrip";
import LeansStrip from "@/components/LeansStrip";
import BetaAccess from "@/components/BetaAccess";
import { auth } from "@/lib/auth";
import { getPrefs } from "@/lib/prefs";
import { getPicksFeed } from "@/lib/picks";
import { getBoardPropsView, type BoardPropGameVM } from "@/lib/cheatsheet";

export const dynamic = "force-dynamic";

export default async function Home() {
  const [oddsResult, openings, trends, betsAnalyzed] = await Promise.all([
    getOdds(),
    getOpenings(),
    getTrendCards(),
    getRecalBetsAnalyzed(),
  ]);
  const { games, movers, sports } = buildBoard(oddsResult.events, openings);

  // Today's card games for the board's "Card games only" toggle
  // (optimization #65) — best-effort: no feed, no toggle.
  let cardGames: string[] = [];
  try {
    const feed = await getPicksFeed();
    cardGames = (feed?.picks ?? []).map((p) => p.game).filter(Boolean);
  } catch {
    /* the toggle simply doesn't render */
  }

  // Player props for the board's Props tab (optimization #90) — a
  // cache-only read of the board-props cache the Cheatsheet maintains;
  // best-effort: no cache today, the tab shows its empty state.
  let propGames: BoardPropGameVM[] = [];
  try {
    const todayET = new Date().toLocaleDateString("en-CA", {
      timeZone: "America/New_York",
    });
    propGames = await getBoardPropsView(todayET);
  } catch {
    /* the Props tab simply shows its empty state */
  }

  // Personalization (steal #5): a signed-in member's favorite sports lead
  // the board. Stable sort — everything else keeps its natural order.
  let orderedGames = games;
  let primaryBook = "";
  try {
    const session = await auth();
    const email = session?.user?.email;
    if (email) {
      const prefs = await getPrefs(email);
      primaryBook = prefs.book || "";
      if (prefs.sports.length > 0) {
        const rank = new Map(prefs.sports.map((s, i) => [s, i]));
        orderedGames = [...games].sort(
          (a, b) => (rank.get(a.sport) ?? 99) - (rank.get(b.sport) ?? 99)
        );
      }
    }
  } catch {
    /* personalization is best-effort */
  }

  return (
    <div>
      {/* Hero */}
      <TrackTicker />
      <CapabilityTicker />

      <div className="mb-8 text-center sm:text-left">
        <div className="inline-flex items-center gap-2 mb-3 px-3 py-1.5 rounded-full border border-gold/40 bg-gold/10 text-gold text-[11px] font-bold uppercase tracking-[0.2em]">
          <span>✦</span>
          {RECORD_FLIPPED
            ? `2027 record epoch — ${betsAnalyzed} graded bets · 2026 archived`
            : `Algo recalibrated Oct 16 — ${betsAnalyzed} bets analyzed`}
        </div>
        <h1 className="font-display text-4xl sm:text-6xl leading-tight">
          MAJOR BOOKS. <span className="gold-text">EVERY LINE WE TRACK.</span>
          <br />
          ZERO MERCY.
        </h1>
        <p className="text-muted mt-3 max-w-2xl">
          Data-driven picks across major sports — every play graded and published,
          win or lose. Opening vs current lines side by side across DraftKings, FanDuel,
          BetMGM and Caesars, with steam alerts and best-price highlighting on every game.
        </p>
        <p className="text-sm font-bold text-paper mt-2">
          A research desk, not a tout — <span className="gold-text">every answer ships with its receipts.</span>
        </p>
        <div className="mt-5 flex flex-wrap gap-3 justify-center sm:justify-start">
          <Link
            href="/picks"
            className="px-5 py-2.5 rounded btn-gold font-bold text-sm"
          >
            Today's Picks 🔒
          </Link>
          <Link
            href="/track-record"
            className="px-5 py-2.5 rounded border border-gold/40 text-gold font-bold text-sm hover:bg-gold/10"
          >
            The Record
          </Link>
        </div>
      </div>

      {/* Social proof — the record, above the fold */}
      <ProofStrip />

      {/* Receipts — operational proof, not claims */}
      <ReceiptsStrip />

      {/* Promo video */}
      <PromoVideo />

      {oddsResult.error && !oddsResult.error.includes("401") && (
          <p className="mt-3 text-xs text-muted bg-white/5 border border-white/10 rounded px-3 py-2 inline-block">
            Lines may be delayed — showing last available data.
          </p>
        )}

      <FeaturedPlays />

      <LongshotStrip showcaseGate />

      <LeansStrip showcaseGate />

      <FeaturedRecord />

      <GoldenRun />

      {/* Where the edge lives — merged recalibration + trends. The whole
          block hides when no trend card clears the showcase floors or
          survives the pulls (post-reset state, 2026-11-11: every card
          pulled by user decision, so the block stays hidden until a
          card is reinstated on the user's approval). */}
      {trends.length > 0 && (
      <div className="mt-6 rounded border border-gold/40 bg-gradient-to-b from-gold/10 to-transparent p-6">
        <div className="flex items-center gap-2 mb-1">
          <span className="text-gold text-lg">✦</span>
          <span className="text-xs font-bold uppercase tracking-[0.2em] text-gold">
            {RECORD_FLIPPED
              ? "2027 record · Where the edge lives"
              : "Recalibrated Oct 16 · Where the edge lives"}
          </span>
        </div>
        <h2 className="font-display text-2xl sm:text-3xl mb-2">
          We found the leak. <span className="gold-text">We fixed it.</span>
        </h2>
        <p className="text-sm text-muted mb-5 max-w-3xl leading-relaxed">
          {RECORD_FLIPPED
            ? `${betsAnalyzed} graded bets in the 2027 record so far. These are the segments clearing our sample and performance floors on 2027 data alone:`
            : `${betsAnalyzed} graded bets analyzed. The data was blunt: our "highest confidence" plays were hitting 38% while mid-tier plays hit 54% — the scale was upside-down. So we rebuilt it: tiers recalibrated, stars sharpened, moneylines prioritized, sport-specific rules. These are the segments that keep winning:`}
        </p>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          {trends.map((t) => (
            <div
              key={t.label}
              className="rounded border border-gold/30 bg-black/40 px-3 py-4 text-center"
            >
              <p className="text-3xl font-bold gold-text">{t.pct}</p>
              <p className="text-xs font-bold text-paper mt-1">{t.label}</p>
              <p className="text-[11px] text-muted mt-0.5">{t.detail}</p>
            </div>
          ))}
        </div>
        <p className="text-[11px] text-muted mt-4 italic">
          Full pick-by-pick record on the Record tab. No cherry-picking — losers included.
          The track record doesn't hide; it improves.
        </p>
      </div>
      )}

      <RecentResults />

      <TrackHighlights />

      <OddsBoard
        games={orderedGames}
        movers={movers}
        sports={sports}
        cardGames={cardGames}
        propGames={propGames}
        primaryBook={primaryBook}
        updatedAt={oddsResult.fetchedAt ? new Date(oddsResult.fetchedAt).toISOString() : ""}
        quotaNote={
          getQuotaRemaining() !== null && getQuotaRemaining()! < 100
            ? `API quota low (${getQuotaRemaining()} left)`
            : undefined
        }
      />

      {/* Beta CTA */}
      <div className="mt-8 mb-4 text-center rounded border border-gold/30 bg-gold/5 px-6 py-8">
        <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-2">
          Beta access
        </p>
        <h2 className="font-display text-2xl sm:text-3xl mb-2">
          Every play that clears the bar. <span className="gold-text">Nothing padded.</span>
        </h2>
        <p className="text-sm text-muted max-w-xl mx-auto mb-5">
          The full card, the Undercard, the Lab and Builder — plus steam alerts
          the moment a line moves on your games.
        </p>
        <BetaAccess />
      </div>
    </div>
  );
}
