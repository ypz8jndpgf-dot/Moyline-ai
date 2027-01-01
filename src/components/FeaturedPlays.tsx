import { getTrackRecord } from "@/lib/store";
import { getPicksFeed } from "@/lib/picks";
import { RECORD_FLIPPED, inCurrentEpoch } from "@/lib/record-epoch";

export default async function FeaturedPlays() {
  const rec = await getTrackRecord();
  // Current-epoch featured (★) record — 2026 stars live in the archive
  // after the Jan 1, 2027 flip and never enter this tally or its floor.
  const stars = rec.picks
    .filter((p) => p.star && p.result !== "Pending" && inCurrentEpoch(p.date))
    .sort((a, b) => (a.date < b.date ? 1 : -1));
  // Pending stars: from track record + today's live feed (feed has today's ★
  // before the morning grader runs).
  const pendingStars = rec.picks
    .filter((p) => p.star && p.result === "Pending" && inCurrentEpoch(p.date))
    .sort((a, b) => (a.date < b.date ? 1 : -1));

  try {
    const feed = await getPicksFeed();
    if (feed?.picks) {
      const todayET = new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
      for (const p of feed.picks) {
        if (p.star) {
          const exists = pendingStars.some((s) => s.game === p.game && s.date === todayET);
          if (!exists) {
            pendingStars.push({
              id: `feed-${p.game}-${todayET}`,
              date: todayET,
              game: p.game,
              play: p.play,
              line: p.price || "",
              book: "",
              sport: "",
              result: "Pending",
              star: true,
              conf: p.confidence?.toString() || "",
              // Optimization #62: a voided/corrected ★ must not read as a
              // live pending play on the homepage either.
              status: p.status || undefined,
              statusNote: p.statusNote || undefined,
            } as any);
          }
        }
      }
    }
  } catch {
    // Feed unavailable — use track record only.
  }

  pendingStars.sort((a, b) => (a.date < b.date ? 1 : -1));
  const w = stars.filter((p) => p.result === "Win").length;
  const l = stars.filter((p) => p.result === "Loss").length;
  const p = stars.filter((p) => p.result === "Push").length;
  // Below .500 the showcase block hides (#117, 2026-12-21) — but say so
  // with a muted line instead of vanishing silently, same as #111.
  if (w + l > 0 && w / (w + l) < 0.5) {
    return (
      <p className="mb-8 text-xs text-muted">
        ★ Featured plays: {w}-{l}
        {p > 0 ? `-${p}` : ""} · below showcase floor — every graded pick
        on the{" "}
        <a href="/track-record" className="underline hover:text-gold">
          full record →
        </a>
      </p>
    );
  }

  const pct = w + l > 0 ? ((w / (w + l)) * 100).toFixed(1) : null;
  const recent = [...pendingStars, ...stars];

  if (stars.length === 0 && pendingStars.length === 0) {
    if (!RECORD_FLIPPED) return null;
    return (
      <p className="mb-8 text-xs text-muted">
        ★ Featured plays: 0-0 in 2027 — the 2026 ★ record is in the{" "}
        <a href="/track-record#archive-2026" className="underline hover:text-gold">
          2026 archive →
        </a>
      </p>
    );
  }

  return (
    <section className="mb-10">
      <div className="card card-glow p-5 sm:p-6 relative overflow-hidden">
        <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-gold to-transparent" />
        <div className="flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-8">
          <div className="shrink-0">
            <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-1">
              ★ Featured plays
            </p>
            <div className="font-display text-4xl">
              <span className="text-emerald-400">{w}</span>
              <span className="text-muted">–</span>
              <span className="text-red-400">{l}</span>
              {p > 0 && (
                <>
                  <span className="text-muted">–</span>
                  <span className="text-zinc-400">{p}</span>
                </>
              )}
              {pct && <span className="text-gold text-2xl ml-3">{pct}%</span>}
            </div>
            <p className="text-xs text-muted mt-1">Biggest-edge plays · verified record</p>
          </div>
          <div className="flex-1 min-w-0 divide-y divide-line/50">
            {recent.map((pick) => {
              // Only feed-derived rows carry a publication status (#62).
              const status = (pick as any).status as string | undefined;
              const statusNote = (pick as any).statusNote as string | undefined;
              return (
              <div key={pick.id} className="py-2 flex items-center gap-3 text-sm">
                <span
                  className={`shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border ${
                    status === "voided"
                      ? "bg-red-500/15 text-red-400 border-red-500/30"
                      : pick.result === "Win"
                        ? "bg-emerald-500/15 text-emerald-400 border-emerald-500/30"
                        : pick.result === "Loss"
                          ? "bg-red-500/15 text-red-400 border-red-500/30"
                          : pick.result === "Pending"
                            ? "bg-amber-500/15 text-gold border-amber-500/30 animate-pulse"
                            : "bg-zinc-500/15 text-zinc-400 border-zinc-500/30"
                  }`}
                >
                  {status === "voided" ? "Voided" : pick.result}
                </span>
                {status === "corrected" && (
                  <span className="shrink-0 px-2 py-0.5 rounded-full text-[10px] font-bold uppercase tracking-wider border bg-amber-500/15 text-amber-300 border-amber-500/30">
                    ✏️ Corrected
                  </span>
                )}
                <div className="min-w-0">
                  <span className="font-bold truncate block sm:inline">{pick.game}</span>
                  <span className="text-muted text-xs sm:ml-2">
                    {pick.play} {pick.line} · {pick.date.slice(5)}
                    {status && statusNote ? ` — ${statusNote}` : ""}
                  </span>
                </div>
              </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
