/**
 * "What's new" feed (optimization #78): one line per shipped member
 * feature, newest first, rendered at /whats-new. Every entry names a
 * feature that actually shipped (optimization backlog "built" items,
 * with their build dates) — when a new build lands, append one entry
 * at the TOP of this list. Nothing aspirational goes here.
 */
export type WhatsNewEntry = {
  /** Build date, "YYYY-MM-DD". */
  date: string;
  title: string;
  blurb: string;
};

export const WHATS_NEW: WhatsNewEntry[] = [
  {
    date: "2027-01-01",
    title: "2027 record epoch is live — 2026 archived in full",
    blurb:
      "The flip we announced Dec 18 is done: the current record grades from Jan 1, 2027, and the complete 2026 record (Oct 16–Dec 31, 2026) — every pick, losers included, plus the 2026 Leans ledger, Longshot ledger, and paper bankroll — sits in the 2026 archive on the Record tab, frozen and permanent. Dec 31 games graded into 2026 before the flip. Nothing was deleted; our research shadows kept accruing across the boundary.",
  },
  {
    date: "2026-12-24",
    title: "⭐ Play of the Day on empty-grid days",
    blurb:
      "At least one play a day: when no grid play clears the gates, the Best Lean headlines the card as Play of the Day — still labeled lean-tier and graded in the Leans record only, never the main record.",
  },
  {
    date: "2026-12-18",
    title: "Jan 1, 2027: a new record epoch — announced in advance",
    blurb:
      "2026 was our learning year, and the system changed underneath its record. On Jan 1, 2027, grading starts over for the current system — and the full 2026 record (Oct 16–Dec 31, 2026) stays archived here permanently, every pick, losers included. The Leans ledger, the Longshot ledger, and the paper bankroll archive with it and start fresh in 2027, their 2026 results kept in the archive too. Nothing is deleted: Dec 31 games grade into 2026 before the flip, and our internal research shadows keep accruing across the boundary. We're saying it now, before it happens, so the flip is a kept promise — not a surprise.",
  },
  {
    date: "2026-12-17",
    title: "A sleeker daily brief",
    blurb:
      "The brief got a redesign: a today-at-a-glance card up top, one clean card per play, and color-coded sections — readable at a glance on your phone.",
  },
  {
    date: "2026-12-16",
    title: "How THE RECORD's story stats are picked",
    blurb:
      "The homepage now says it plainly: the two story stats beside the all-time record are the best segments clearing our sample and performance floors, re-picked daily — every segment, good or bad, stays on the full record.",
  },
  {
    date: "2026-12-15",
    title: "Below-floor tiers say so",
    blurb:
      "When the Leans or Longshot tier falls below its homepage showcase floor, it no longer vanishes silently — a muted line shows its ledger and links to the full record. Still published daily, still graded.",
  },
  {
    date: "2026-12-14",
    title: "Longshot card: start time, live score, open at book",
    blurb:
      "The Longshot of the Day now shows when it locks, a live score with Won / Lost once final, and an \"Open at book\" link — same treatment as card picks.",
  },
  {
    date: "2026-12-12",
    title: "Live scores on the Leans",
    blurb:
      "Each lean shows a live scoreline and a Won / Lost marker once final, so you can see how it settled the night it plays — the grader's verdict lands in the ledger next morning.",
  },
  {
    date: "2026-12-07",
    title: "📌 The Leans",
    blurb:
      "A new tier under the grid: up to three ranked leans a day — the strongest researched plays that didn't clear the card's bar, labeled as exactly that. Graded in their own public ledger, kept out of the main record.",
  },
  {
    date: "2026-11-19",
    title: "\"Your book only\" — now on the Props tab",
    blurb:
      "The odds board's Player props tab takes the same \"Your book only\" toggle as the Games view: prop lines narrow to where your book hangs the best price, and any player it doesn't lead keeps the full ladder.",
  },
  {
    date: "2026-11-19",
    title: "Copy card includes the Top 3",
    blurb:
      "Weekend copy-card pastes now carry the 🏈 Top 3 Football Plays block too — the whole card drops into a group chat in one paste.",
  },
  {
    date: "2026-11-19",
    title: "Open at your book — now on props too",
    blurb:
      "Notable props carry the same \"Open at <book>\" link as card picks: one tap from the prop lean to the book that quoted its price.",
  },
  {
    date: "2026-11-14",
    title: "Open at your book",
    blurb:
      "Every card pick now carries an \"Open at <book>\" link to your book's sportsbook — one tap instead of hunting the app for the game yourself.",
  },
  {
    date: "2026-11-14",
    title: "Add tonight's games to your calendar",
    blurb:
      "A 📅 button atop the card downloads today's games as a calendar file — matchup, start time, and the pick in the event note.",
  },
  {
    date: "2026-11-14",
    title: "What's new",
    blurb: "This page. New features get one line here the day they ship, so nothing lands silently anymore.",
  },
  {
    date: "2026-11-13",
    title: "Prop line alerts",
    blurb:
      "Line alerts now cover player props: set a target on a prop line and get pinged when the board reaches it.",
  },
  {
    date: "2026-11-13",
    title: "\"What did I miss\" inbox",
    blurb:
      "Missed a push? The Inbox tab keeps the last 7 days of alerts sent to you — card-live, new picks, the ★ alarm — so nothing is silently lost.",
  },
  {
    date: "2026-11-13",
    title: "Share your tail record",
    blurb:
      "My Tails now has a share card: your tail record as a branded image, with numbers drawn only from your verified graded tails.",
  },
  {
    date: "2026-11-11",
    title: "Won / Lost markers for props",
    blurb: "Settled prop picks on the card now carry the same Won / Lost marker sides and totals already had.",
  },
  {
    date: "2026-11-11",
    title: "Live score + countdown on My Tails",
    blurb: "Your tailed games show a live score and a starts-in countdown right on My Tails while they're in play.",
  },
  {
    date: "2026-11-10",
    title: "Won / Lost marker on settled picks",
    blurb: "Yesterday's card picks show their result on the card itself — no trip to the record page to see how a play landed.",
  },
  {
    date: "2026-11-10",
    title: "\"Card games only\" on the odds board",
    blurb: "One toggle filters the board to just the games on today's card.",
  },
  {
    date: "2026-11-10",
    title: "Export My Tails as CSV",
    blurb: "Your full tail history downloads as a spreadsheet from My Tails.",
  },
  {
    date: "2026-11-09",
    title: "\"Passes we considered\" on the card",
    blurb: "The games the desk researched and passed on are listed under the card, each with the one-line reason it didn't clear.",
  },
  {
    date: "2026-11-09",
    title: "Voided / corrected pick banners",
    blurb:
      "If a published pick is ever wrong after the fact, it shows a VOIDED or CORRECTED banner everywhere — and members who tailed it get alerted.",
  },
  {
    date: "2026-11-09",
    title: "\"Send me a test push\"",
    blurb: "The push bell can send you a test notification, so you can prove alerts work before the ★ alarm ever depends on them.",
  },
  {
    date: "2026-11-08",
    title: "Compare all books",
    blurb: "Each card pick expands to every book's live price for that market, with the best one marked.",
  },
  {
    date: "2026-11-08",
    title: "Top 3 Football Plays on the card",
    blurb: "Saturday and Sunday cards carry the day's three best football leans as their own ranked block.",
  },
  {
    date: "2026-11-08",
    title: "\"Lock it in\" hedge math",
    blurb: "My Tails shows the hedge math on a live tail — what locking in a profit (or cutting a loss) would take.",
  },
  {
    date: "2026-11-07",
    title: "Tail the whole card",
    blurb: "One tap on the card tails every upcoming play you haven't tailed yet.",
  },
  {
    date: "2026-11-07",
    title: "\"Card locks soon\" push",
    blurb: "A heads-up push lands before the day's first game starts, while every play on the card is still open.",
  },
  {
    date: "2026-11-07",
    title: "Live prices on My Tails",
    blurb: "Tailed picks show the current board price next to the price you tailed at.",
  },
  {
    date: "2026-11-05",
    title: "\"Starts in…\" countdown",
    blurb: "Upcoming card picks count down to their start time, then flip to a Live badge at tip.",
  },
  {
    date: "2026-11-02",
    title: "Filter the card by sport",
    blurb: "Chips atop the card narrow the grid to one sport, with counts — the ranked order never changes.",
  },
  {
    date: "2026-11-01",
    title: "Copy the whole card",
    blurb: "One button copies the full ranked card as plain text for dropping into a group chat.",
  },
  {
    date: "2026-11-01",
    title: "\"Tailed it\" links in the brief email",
    blurb: "Each pick in the morning brief carries its own tail link — one tap records the tail and lands you signed-in on My Tails.",
  },
  {
    date: "2026-10-30",
    title: "Sort the card by start time",
    blurb: "A toggle re-orders the card by first pitch / tip / kickoff; the rank badges keep the desk's order either way.",
  },
];
