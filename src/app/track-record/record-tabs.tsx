"use client";

import { useEffect, useState } from "react";
import type { TrackPick, TrackRecord } from "@/lib/store";
import type { DaySummary, RecordAnalytics, SegmentRow } from "@/lib/records";
import type { ClvMovement } from "@/lib/clv";
import type { CalibrationData } from "@/lib/calibration";
import type { LeansEntry, LeansTally } from "@/lib/leans";
import type { LongshotEntry, LongshotTally } from "@/lib/longshot";
import RecordResetNotice from "@/components/RecordResetNotice";
import {
  RECORD_START,
  RECORD_FLIPPED,
  ARCHIVE_2026,
  inArchive2026,
} from "@/lib/record-epoch";

/** Leans Ledger row as prepared server-side (units already resolved). */
export type LeansRow = LeansEntry & { units: number };

type Tab = "all" | "opt" | "archive";

/** Local copy of lib/clv's formatter — this is a client component and
 *  must not import the server-only clv module at runtime. */
function formatClvMovement(m: ClvMovement): string {
  if (m.unit === "cents") return `${m.movement > 0 ? "+" : ""}${Math.round(m.movement)}¢`;
  const v = Math.round(m.movement * 10) / 10;
  return `${v > 0 ? "+" : ""}${v.toFixed(1)}`;
}

function tally(list: TrackPick[]) {
  const w = list.filter((x) => x.result === "Win").length;
  const l = list.filter((x) => x.result === "Loss").length;
  const p = list.filter((x) => x.result === "Push").length;
  const pending = list.filter((x) => x.result === "Pending").length;
  const decided = w + l;
  const pct = decided > 0 ? ((w / decided) * 100).toFixed(1) : null;
  return { w, l, p, pending, decided, pct };
}

/**
 * Aggregate beat-the-close tally (#115) from each graded pick's persisted
 * `clv` verdict — the same prefix classifier the grader uses
 * (grade_tracker.py clv_class): "Win"/"CLV-Win (+x)" beat the close,
 * "Loss"/"CLV-Loss (-x)" lost to it, "CLV-Flat (0)" matched it, anything
 * else ("N/A", missing) has no closing line. Losses and flats stay in
 * the denominator — the per-pick ⚡ badge only ever shows the wins, so
 * this line is where the full CLV story ties out.
 */
function clvTally(list: TrackPick[]) {
  let win = 0;
  let loss = 0;
  let flat = 0;
  let na = 0;
  for (const p of list) {
    if (p.result === "Pending") continue;
    const s = (p.clv || "").trim();
    if (s === "Win" || s.startsWith("CLV-Win")) win++;
    else if (s === "Loss" || s.startsWith("CLV-Loss")) loss++;
    else if (s.startsWith("CLV-Flat")) flat++;
    else na++;
  }
  const graded = win + loss + flat;
  const pct = graded > 0 ? ((win / graded) * 100).toFixed(1) : null;
  return { win, loss, flat, na, graded, pct };
}

function BeatCloseLine({ picks }: { picks: TrackPick[] }) {
  const c = clvTally(picks);
  const explainer = (
    <span className="block text-xs mt-1">
      Beating the close means the price we published beat the market&apos;s
      final price before the game started — the process grade pros trust
      most, because it measures the price you got, not just whether the
      pick won.
      {c.pct !== null && parseFloat(c.pct) < 50
        ? " Ours is below half so far, which is exactly why it's printed."
        : ""}
    </span>
  );
  if (c.graded === 0) {
    return (
      <p className="text-sm text-muted mb-6 max-w-2xl">
        ⚡ Beat the close: no closing-line verdicts recorded on graded picks
        yet — CLV wins, losses and flats will all count here once they are.
        {explainer}
      </p>
    );
  }
  return (
    <p className="text-sm text-muted mb-6 max-w-2xl">
      ⚡ Beat the close on{" "}
      <span className="font-bold text-white">
        {c.win} of {c.graded}
      </span>{" "}
      graded picks with a closing line ({c.pct}%) — {c.loss} CLV losses and{" "}
      {c.flat} flat counted, not hidden
      {c.na > 0 && <> · {c.na} graded picks have no closing line (N/A)</>}.
      {explainer}
    </p>
  );
}

function ResultBadge({ result }: { result: TrackPick["result"] }) {
  const styles: Record<string, string> = {
    Win: "bg-emerald-500/15 text-emerald-400 border-emerald-500/30",
    Loss: "bg-red-500/15 text-red-400 border-red-500/30",
    Push: "bg-zinc-500/15 text-zinc-400 border-zinc-500/30",
    Pending: "bg-amber-500/15 text-gold border-amber-500/30 animate-pulse",
  };
  return (
    <span className={`inline-block px-2.5 py-0.5 rounded-full text-[11px] font-bold uppercase tracking-wider border ${styles[result]}`}>
      {result}
    </span>
  );
}

function StatCards({ t }: { t: ReturnType<typeof tally> }) {
  const stats: [string, string | number, string][] = [
    ["Wins", t.w, "text-emerald-400"],
    ["Losses", t.l, "text-red-400"],
    ["Pushes", t.p, "text-zinc-400"],
    ["Win %", t.pct === null ? "—" : `${t.pct}%`, "text-gold"],
  ];
  return (
    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
      {stats.map(([label, val, cls]) => (
        <div key={label} className="card p-5 text-center relative overflow-hidden">
          <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
          <div className={`font-display text-4xl ${cls}`}>{val}</div>
          <div className="text-[11px] uppercase tracking-[0.2em] text-muted mt-1">{label}</div>
        </div>
      ))}
    </div>
  );
}

function WinBar({ t }: { t: ReturnType<typeof tally> }) {
  if (t.decided === 0) return null;
  const wPct = (t.w / t.decided) * 100;
  return (
    <div className="mt-4">
      <div className="h-2 rounded-full bg-zinc-800 overflow-hidden flex">
        <div className="h-full bg-gradient-to-r from-emerald-500 to-emerald-400 transition-all" style={{ width: `${wPct}%` }} />
        <div className="h-full bg-gradient-to-r from-red-500 to-red-400" style={{ width: `${100 - wPct}%` }} />
      </div>
      <div className="flex justify-between text-[11px] text-muted mt-1.5">
        <span>{t.decided} decided picks</span>
        {t.pending > 0 && <span className="text-gold">{t.pending} pending</span>}
      </div>
    </div>
  );
}

function Featured({ picks }: { picks: TrackPick[] }) {
  const stars = tally(picks.filter((x) => x.star));
  const bySport = new Map<string, TrackPick[]>();
  for (const x of picks) {
    const s = x.sport || "Other";
    if (!bySport.has(s)) bySport.set(s, []);
    bySport.get(s)!.push(x);
  }
  let best: { name: string; t: ReturnType<typeof tally> } | null = null;
  for (const [name, list] of bySport) {
    const t = tally(list);
    if (t.decided >= 8 && (!best || parseFloat(t.pct ?? "0") > parseFloat(best.t.pct ?? "0"))) best = { name, t };
  }
  const cards: { label: string; t: ReturnType<typeof tally> }[] = [];
  if (stars.decided > 0) cards.push({ label: "★ Featured plays", t: stars });
  if (best) cards.push({ label: `Best sport · ${best.name}`, t: best.t });
  if (cards.length === 0) return null;
  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-3">Featured angles</p>
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-3">
        {cards.map(({ label, t }) => (
          <div key={label} className="card p-5">
            <div className="font-display text-2xl text-gold">
              {t.w}-{t.l}{t.p ? `-${t.p}` : ""}
            </div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-muted mt-1">{label}</div>
            <div className="text-xs text-muted mt-1">{t.pct}% of decided</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted mb-8 max-w-2xl">
        Defined subsets of the verified record — sharpened ★ plays and best sport (min. 8 decided). Every pick is listed below; nothing is hidden.
      </p>
    </div>
  );
}

function PickTable({
  picks,
  clvByPick,
}: {
  picks: TrackPick[];
  clvByPick?: Record<string, ClvMovement>;
}) {
  const sorted = [...picks].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return (
    <div className="card overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.2em] text-muted border-b border-line bg-white/[0.02]">
              <th className="text-left p-3.5">Date</th>
              <th className="text-left p-3.5">Game</th>
              <th className="text-left p-3.5">Play</th>
              <th className="text-left p-3.5">Result</th>
              <th className="text-left p-3.5">Final</th>
            </tr>
          </thead>
          <tbody>
            {sorted.map((pick) => (
              <tr key={pick.id} className="border-b border-line/50 last:border-0 hover:bg-white/[0.02] transition-colors">
                <td className="p-3.5 text-muted text-xs whitespace-nowrap">{pick.date}</td>
                <td className="p-3.5 font-bold">
                  {pick.star && <span className="text-gold mr-1.5">★</span>}
                  {pick.game} <span className="text-muted font-normal text-xs">· {pick.sport}</span>
                </td>
                <td className="p-3.5 whitespace-nowrap">
                  {pick.play} <span className="text-muted text-xs">{pick.line} · {pick.book}</span>
                  {clvByPick?.[pick.id] && clvByPick[pick.id].movement > 0 && (
                    <span className="block text-[10px] font-bold text-emerald-400 mt-0.5">
                      ⚡ Beat the close {formatClvMovement(clvByPick[pick.id])}
                    </span>
                  )}
                </td>
                <td className="p-3.5"><ResultBadge result={pick.result} /></td>
                <td className="p-3.5 text-muted text-xs">{pick.final}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/* ----- Units / trajectory / segments (server-computed in lib/records) -- */

function fmtUnits(u: number): string {
  return `${u >= 0 ? "+" : "-"}${Math.abs(u).toFixed(1)}u`;
}

/** Segment tables carry cent precision so every column a member can sum
 *  ties to the header total (#100). */
function fmtUnits2(u: number): string {
  return `${u >= 0 ? "+" : "-"}${Math.abs(u).toFixed(2)}u`;
}

function fmtRoi(roiPct: number | null): string {
  if (roiPct === null) return "—";
  return `${roiPct >= 0 ? "+" : "-"}${Math.abs(roiPct).toFixed(1)}%`;
}

function UnitsBand({
  analytics,
  archive = false,
}: {
  analytics: RecordAnalytics;
  archive?: boolean;
}) {
  const { allTime, preRecal, postRecal, archive2026 } = analytics;
  const cards: { label: string; value: string; sub: string; cls: string }[] = [
    {
      label: RECORD_FLIPPED ? "2027 units" : "All-time units",
      value: fmtUnits(allTime.units.units),
      sub: `${allTime.w}–${allTime.l}${allTime.p ? `–${allTime.p}` : ""} ${RECORD_FLIPPED ? "in 2027" : "all-time"}`,
      cls: allTime.units.units >= 0 ? "text-emerald-400" : "text-red-400",
    },
    {
      label: RECORD_FLIPPED ? "2027 ROI" : "All-time ROI",
      value: fmtRoi(allTime.units.roiPct),
      sub: "return on units risked",
      cls: (allTime.units.roiPct ?? 0) >= 0 ? "text-emerald-400" : "text-red-400",
    },
    RECORD_FLIPPED
      ? {
          label: "2026 archive units",
          value: fmtUnits(archive2026.units.units),
          sub: `${archive2026.w}–${archive2026.l}${archive2026.p ? `–${archive2026.p}` : ""} · ${ARCHIVE_2026.rangeLabel}, frozen`,
          cls: archive2026.units.units >= 0 ? "text-emerald-400" : "text-red-400",
        }
      : {
          label: "Before Oct 16",
          value: fmtUnits(preRecal.units.units),
          sub: `${preRecal.w}–${preRecal.l}${preRecal.p ? `–${preRecal.p}` : ""} · pre-recalibration`,
          cls: preRecal.units.units >= 0 ? "text-emerald-400" : "text-red-400",
        },
    RECORD_FLIPPED
      ? {
          label: "2026 archive ROI",
          value: fmtRoi(archive2026.units.roiPct),
          sub: "archived baseline · never rewritten",
          cls: (archive2026.units.roiPct ?? 0) >= 0 ? "text-emerald-400" : "text-red-400",
        }
      : {
          label: "Since Oct 16",
          value: fmtUnits(postRecal.units.units),
          sub: `${postRecal.w}–${postRecal.l}${postRecal.p ? `–${postRecal.p}` : ""} · post-recalibration`,
          cls: postRecal.units.units >= 0 ? "text-emerald-400" : "text-red-400",
        },
  ];
  return (
    <div className="mb-8">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-3">
        Units · at published prices
      </p>
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {cards.map((c) => (
          <div key={c.label} className="card p-5 text-center relative overflow-hidden">
            <div className="absolute inset-x-0 top-0 h-0.5 bg-gradient-to-r from-transparent via-gold/60 to-transparent" />
            <div className={`font-display text-3xl sm:text-4xl ${c.cls}`}>{c.value}</div>
            <div className="text-[11px] uppercase tracking-[0.2em] text-muted mt-1">{c.label}</div>
            <div className="text-xs text-muted mt-1">{c.sub}</div>
          </div>
        ))}
      </div>
      <p className="text-xs text-muted mt-2">
        1 unit risked per pick at the price it was published at · computed on{" "}
        {archive
          ? `${archive2026.units.priced} of ${archive2026.units.graded} archived`
          : `${allTime.units.priced} of ${allTime.units.graded}`}{" "}
        graded picks with a recorded price.
      </p>
    </div>
  );
}

function TrajectoryChart({ analytics }: { analytics: RecordAnalytics }) {
  const pts = analytics.trajectory;
  if (pts.length < 2) return null;
  const W = 720, H = 260, PL = 48, PR = 16, PT = 20, PB = 28;
  const iw = W - PL - PR, ih = H - PT - PB;
  const day = (d: string) => Date.parse(`${d}T12:00:00Z`) / 86400000;
  const x0 = day(pts[0].date);
  const x1 = day(pts[pts.length - 1].date);
  let lo = Math.min(0, ...pts.map((p) => p.cumUnits));
  let hi = Math.max(0, ...pts.map((p) => p.cumUnits));
  const padY = Math.max(1, (hi - lo) * 0.1);
  lo -= padY;
  hi += padY;
  const X = (d: string) => PL + ((day(d) - x0) / Math.max(1, x1 - x0)) * iw;
  const Y = (v: number) => PT + (1 - (v - lo) / (hi - lo)) * ih;
  const all = [{ date: pts[0].date, cumUnits: 0 }, ...pts];
  const line = all
    .map((p) => `${X(p.date).toFixed(1)},${Y(p.cumUnits).toFixed(1)}`)
    .join(" ");
  const last = pts[pts.length - 1];
  const area = `${PL},${Y(0).toFixed(1)} ${line} ${X(last.date).toFixed(1)},${Y(0).toFixed(1)}`;
  const recalX = X(analytics.recalDate);
  const recalLabelAnchor = recalX > W * 0.55 ? "end" : "middle";
  const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  const fmtDate = (d: string) => {
    const [, m, dd] = d.split("-");
    return `${MONTHS[parseInt(m, 10) - 1]} ${parseInt(dd, 10)}`;
  };
  return (
    <div className="mb-8">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-3">
        Units trajectory · cumulative
      </p>
      <div className="card p-4 sm:p-5">
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto" role="img" aria-label="Cumulative units over time">
          {/* zero line */}
          <line x1={PL} x2={W - PR} y1={Y(0)} y2={Y(0)} stroke="#3f3f46" strokeDasharray="3 4" strokeWidth="1" />
          {/* recalibration marker */}
          <line x1={recalX} x2={recalX} y1={PT} y2={H - PB} stroke="#f5c518" strokeDasharray="4 4" strokeWidth="1" opacity="0.7" />
          <text x={recalX} y={PT - 6} textAnchor={recalLabelAnchor} fontSize="11" fill="#f5c518" fontWeight="bold">
            {RECORD_FLIPPED ? "Jan 1 · 2027 epoch" : "Oct 16 · algo recalibrated"}
          </text>
          {/* area + line */}
          <polygon points={area} fill="#f5c518" opacity="0.08" />
          <polyline points={line} fill="none" stroke="#f5c518" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
          <circle cx={X(last.date)} cy={Y(last.cumUnits)} r="4" fill="#f5c518" />
          <text x={X(last.date)} y={Y(last.cumUnits) - 10} textAnchor="end" fontSize="12" fill="#f5c518" fontWeight="bold">
            {fmtUnits(last.cumUnits)}
          </text>
          {/* y axis labels */}
          <text x={PL - 6} y={Y(hi - padY) + 4} textAnchor="end" fontSize="10" fill="#a1a1aa">
            {fmtUnits(hi - padY)}
          </text>
          <text x={PL - 6} y={Y(lo + padY) + 4} textAnchor="end" fontSize="10" fill="#a1a1aa">
            {fmtUnits(lo + padY)}
          </text>
          {/* x axis labels */}
          <text x={PL} y={H - 6} textAnchor="start" fontSize="10" fill="#a1a1aa">
            {fmtDate(pts[0].date)}
          </text>
          <text x={W - PR} y={H - 6} textAnchor="end" fontSize="10" fill="#a1a1aa">
            {fmtDate(last.date)}
          </text>
        </svg>
        <p className="text-xs text-muted mt-2">
          {RECORD_FLIPPED
            ? "Every graded 2027 pick at its published price, cumulative from Jan 1, 2027. The 2026 curve is frozen in the archive tab."
            : "Every graded pick at its published price — the dip is the old algo; the line since the Oct 16 recalibration is the current one."}
        </p>
      </div>
    </div>
  );
}

/* ----- Daily results calendar (optimization #47) --------------------- */
/* Month grid shaded by each day's units. Every number comes from the   */
/* server-computed DaySummary rows (lib/records: same tally/unitsFor    */
/* as the trajectory above) and the day detail lists the page's own     */
/* graded picks — nothing is recomputed here.                           */

const CAL_MONTHS = [
  "January", "February", "March", "April", "May", "June",
  "July", "August", "September", "October", "November", "December",
];

function fmtDayLabel(dateStr: string): string {
  const [y, m, d] = dateStr.split("-").map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d, 12));
  return dt.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    timeZone: "America/New_York",
  });
}

function ResultsCalendar({
  days,
  picks,
}: {
  days: DaySummary[];
  picks: TrackPick[];
}) {
  const byDate = new Map(days.map((d) => [d.date, d]));
  const lastDate = days.length > 0 ? days[days.length - 1].date : "";
  const [cursor, setCursor] = useState(() => {
    const [y, m] = (lastDate || "2026-01-01").split("-").map(Number);
    return { y, m };
  });
  const [selected, setSelected] = useState<string>(lastDate);

  if (days.length === 0) return null;
  const first = days[0];
  const last = days[days.length - 1];

  const minKey = first.date.slice(0, 7);
  const maxKey = last.date.slice(0, 7);
  const cursorKey = `${cursor.y}-${String(cursor.m).padStart(2, "0")}`;
  const stepMonth = (dir: 1 | -1) => {
    setCursor((c) => {
      const d = new Date(Date.UTC(c.y, c.m - 1 + dir, 1));
      return { y: d.getUTCFullYear(), m: d.getUTCMonth() + 1 };
    });
  };

  const firstWeekday = new Date(Date.UTC(cursor.y, cursor.m - 1, 1)).getUTCDay();
  const daysInMonth = new Date(Date.UTC(cursor.y, cursor.m, 0)).getUTCDate();
  const cells: (string | null)[] = [
    ...Array<null>(firstWeekday).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) =>
      `${cursor.y}-${String(cursor.m).padStart(2, "0")}-${String(i + 1).padStart(2, "0")}`
    ),
  ];

  const selDay = byDate.get(selected);
  const selPicks = picks.filter((p) => p.date === selected);

  const cellCls = (d: DaySummary): string => {
    if (d.priced === 0 || d.units === 0)
      return "bg-white/[0.03] border-line text-zinc-300";
    return d.units > 0
      ? "bg-emerald-500/15 border-emerald-500/30 text-emerald-300"
      : "bg-red-500/15 border-red-500/30 text-red-300";
  };

  return (
    <div className="mb-8">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-3">
        Daily results · calendar
      </p>
      <div className="card p-4 sm:p-5">
        <div className="flex items-center justify-between mb-3">
          <button
            onClick={() => stepMonth(-1)}
            disabled={cursorKey <= minKey}
            className="px-3 py-1.5 rounded-full border border-line text-sm font-bold text-muted hover:text-gold disabled:opacity-30 disabled:hover:text-muted"
            aria-label="Previous month"
          >
            ←
          </button>
          <span className="font-display text-lg">
            {CAL_MONTHS[cursor.m - 1]} {cursor.y}
          </span>
          <button
            onClick={() => stepMonth(1)}
            disabled={cursorKey >= maxKey}
            className="px-3 py-1.5 rounded-full border border-line text-sm font-bold text-muted hover:text-gold disabled:opacity-30 disabled:hover:text-muted"
            aria-label="Next month"
          >
            →
          </button>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {["S", "M", "T", "W", "T", "F", "S"].map((d, i) => (
            <div key={i} className="text-center text-[10px] font-bold uppercase tracking-widest text-muted pb-1">
              {d}
            </div>
          ))}
          {cells.map((dateStr, i) => {
            if (dateStr === null) return <div key={`blank-${i}`} />;
            const dayNum = Number(dateStr.slice(8));
            const d = byDate.get(dateStr);
            if (!d) {
              return (
                <div key={dateStr} className="rounded-lg border border-transparent px-1 py-1.5 text-center">
                  <span className="text-xs text-muted/50">{dayNum}</span>
                </div>
              );
            }
            return (
              <button
                key={dateStr}
                onClick={() => setSelected(dateStr)}
                className={`rounded-lg border px-1 py-1.5 text-center transition-all hover:border-gold/50 ${cellCls(d)} ${
                  selected === dateStr ? "ring-1 ring-gold border-gold/60" : ""
                }`}
              >
                <span className="block text-xs font-bold">{dayNum}</span>
                <span className="block text-[10px] font-bold whitespace-nowrap">
                  {d.w}–{d.l}
                  {d.p > 0 ? `–${d.p}` : ""}
                </span>
                {d.priced > 0 && (
                  <span className="block text-[10px] whitespace-nowrap">{fmtUnits(d.units)}</span>
                )}
              </button>
            );
          })}
        </div>
        {selDay && (
          <div className="mt-4 border-t border-line pt-4">
            <p className="text-sm font-bold mb-2">
              {fmtDayLabel(selected)}{" "}
              <span className="text-muted font-normal">
                · {selDay.w}–{selDay.l}
                {selDay.p > 0 ? `–${selDay.p}` : ""}
                {selDay.priced > 0 && <> · {fmtUnits(selDay.units)}</>}
                {selDay.priced < selDay.graded && (
                  <> · units on {selDay.priced} of {selDay.graded} priced picks</>
                )}
              </span>
            </p>
            {selPicks.length === 0 ? (
              <p className="text-xs text-muted">No graded picks on this day.</p>
            ) : (
              <ul className="space-y-2">
                {selPicks.map((pick) => (
                  <li key={pick.id} className="flex items-center gap-3 text-sm">
                    <ResultBadge result={pick.result} />
                    <span className="font-bold">
                      {pick.star && <span className="text-gold mr-1.5">★</span>}
                      {pick.game}{" "}
                      <span className="text-muted font-normal text-xs">· {pick.sport}</span>
                    </span>
                    <span className="whitespace-nowrap">
                      {pick.play}{" "}
                      <span className="text-muted text-xs">{pick.line} · {pick.book}</span>
                    </span>
                    <span className="text-muted text-xs ml-auto text-right">{pick.final}</span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
        <p className="text-xs text-muted mt-3">
          Shaded by the day&apos;s units at published prices — the same per-day tallies as the
          table below. Tap a day for its picks.
        </p>
      </div>
    </div>
  );
}

function SegmentTable({ title, rows }: { title: string; rows: SegmentRow[] }) {
  if (rows.length === 0) return null;
  const totW = rows.reduce((a, r) => a + r.stat.w, 0);
  const totL = rows.reduce((a, r) => a + r.stat.l, 0);
  const totP = rows.reduce((a, r) => a + r.stat.p, 0);
  const totUnits = rows.reduce((a, r) => a + r.stat.units.units, 0);
  const totPriced = rows.reduce((a, r) => a + r.stat.units.priced, 0);
  const totPct = totW + totL > 0 ? (totW / (totW + totL)) * 100 : null;
  const totRoi = totPriced > 0 ? (totUnits / totPriced) * 100 : null;
  return (
    <div className="card overflow-hidden">
      <p className="text-[11px] font-bold uppercase tracking-[0.2em] text-gold p-3.5 pb-0">
        {title}
      </p>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] uppercase tracking-[0.2em] text-muted border-b border-line">
              <th className="text-left p-3.5">Segment</th>
              <th className="text-left p-3.5">Record</th>
              <th className="text-left p-3.5">Win %</th>
              <th className="text-left p-3.5">Units</th>
              <th className="text-left p-3.5">ROI</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.label} className="border-b border-line/50 last:border-0 hover:bg-white/[0.02] transition-colors">
                <td className="p-3.5 font-bold whitespace-nowrap">{r.label}</td>
                <td className="p-3.5 whitespace-nowrap">
                  <span className="text-emerald-400">{r.stat.w}</span>
                  <span className="text-muted">–</span>
                  <span className="text-red-400">{r.stat.l}</span>
                  {r.stat.p > 0 && (
                    <>
                      <span className="text-muted">–</span>
                      <span className="text-zinc-400">{r.stat.p}</span>
                    </>
                  )}
                </td>
                <td className="p-3.5 text-gold font-bold whitespace-nowrap">
                  {r.stat.pct === null ? "—" : `${r.stat.pct.toFixed(1)}%`}
                </td>
                <td className={`p-3.5 font-bold whitespace-nowrap ${r.stat.units.units >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                  {fmtUnits2(r.stat.units.units)}
                </td>
                <td className="p-3.5 text-muted whitespace-nowrap">{fmtRoi(r.stat.units.roiPct)}</td>
              </tr>
            ))}
          </tbody>
          <tfoot>
            <tr className="border-t-2 border-line bg-white/[0.03]">
              <td className="p-3.5 font-bold whitespace-nowrap uppercase tracking-wider text-xs">Total</td>
              <td className="p-3.5 whitespace-nowrap font-bold">
                <span className="text-emerald-400">{totW}</span>
                <span className="text-muted">–</span>
                <span className="text-red-400">{totL}</span>
                {totP > 0 && (
                  <>
                    <span className="text-muted">–</span>
                    <span className="text-zinc-400">{totP}</span>
                  </>
                )}
              </td>
              <td className="p-3.5 text-gold font-bold whitespace-nowrap">
                {totPct === null ? "—" : `${totPct.toFixed(1)}%`}
              </td>
              <td className={`p-3.5 font-bold whitespace-nowrap ${totUnits >= 0 ? "text-emerald-400" : "text-red-400"}`}>
                {fmtUnits2(totUnits)}
              </td>
              <td className="p-3.5 text-muted whitespace-nowrap">{fmtRoi(totRoi)}</td>
            </tr>
          </tfoot>
        </table>
      </div>
    </div>
  );
}

function SegmentTables({
  analytics,
  archive = false,
}: {
  analytics: RecordAnalytics;
  archive?: boolean;
}) {
  return (
    <div className="mb-8">
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-3">
        Record by segment ·{" "}
        {archive
          ? `2026 archive (${ARCHIVE_2026.rangeLabel})`
          : RECORD_FLIPPED
            ? "2027"
            : "all-time"}
      </p>
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-3 mb-3">
        <SegmentTable
          title="By sport"
          rows={archive ? analytics.archiveBySport : analytics.bySport}
        />
        <SegmentTable
          title="By play type"
          rows={archive ? analytics.archiveByType : analytics.byType}
        />
      </div>
      <SegmentTable
          title="Player props by market"
          rows={archive ? analytics.archivePropMarkets : analytics.propMarkets}
        />
      <p className="text-xs text-muted mt-2 max-w-2xl">
        Every segment of the verified record — the strong and the weak alike. Nothing is
        filtered out; segments are how the algo decides where its edge actually lives.
      </p>
    </div>
  );
}

function fmtCalDate(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(`${iso}T12:00:00Z`);
  return d.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  });
}

/**
 * Model calibration — the accountability view for the win% the site now
 * displays: picks grouped by the win% the model's fair price implied,
 * against what actually happened. Data: src/lib/calibration.json,
 * generated from results-tracker.md by scripts/build-calibration.py.
 * Thin bands (n<30) are daggered and never headlined. The "We show"
 * column is the guarded 2-step fit (calibration.json `fit`, adopted
 * 2026-11-30, epoch E10, pinned) that
 * src/lib/winprob.ts applies to model probabilities at display time.
 */
function CalibrationSection({ cal }: { cal: CalibrationData }) {
  if (!cal || cal.n === 0 || !cal.bands?.length) return null;
  return (
    <div className="mb-8">
      <div className="flex items-center gap-2 mb-3">
        <span className="text-xs font-bold uppercase tracking-[0.3em] text-gold">
          Model calibration — 2026 archive
        </span>
        <span className="text-[11px] text-muted">
          2026 archive model evidence — when the model said it, did it happen?
        </span>
      </div>
      <div className="card p-5 max-w-2xl">
        <p className="text-xs text-muted leading-relaxed mb-4">
          Every pick is stamped with a model win% — the implied probability of the
          fair price the brief published. This is the frozen 2026 archive
          evidence behind the win% shown on today&apos;s picks (the 2027 record
          grades separately above). Grouped by what the model claimed, here
          is what the graded 2026 record shows:{" "}
          <span className="text-paper font-bold">
            n={cal.n} graded picks with a published price + edge,{" "}
            {fmtCalDate(cal.windowStart)} – {fmtCalDate(cal.windowEnd)}
          </span>
          {cal.pushes > 0 ? ` (${cal.pushes} pushes excluded)` : ""}. Realized
          win% excludes pushes.
        </p>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[11px] uppercase tracking-widest text-muted border-b border-line">
              <th className="py-2 pr-3 font-bold">Model win%</th>
              <th className="py-2 pr-3 font-bold">Model avg</th>
              <th className="py-2 pr-3 font-bold">We show</th>
              <th className="py-2 pr-3 font-bold">Realized</th>
              <th className="py-2 font-bold text-right">n</th>
            </tr>
          </thead>
          <tbody>
            {cal.bands.map((b) => (
              <tr key={b.label} className="border-b border-line/50">
                <td className="py-2 pr-3 font-bold text-paper">
                  {b.label}
                  {b.thin ? <span className="text-gold"> †</span> : ""}
                </td>
                <td className="py-2 pr-3 text-muted">
                  {b.meanPredicted !== null ? `${b.meanPredicted.toFixed(1)}%` : "—"}
                </td>
                <td className="py-2 pr-3 text-goldsoft">
                  {b.meanFitted !== null ? `${b.meanFitted.toFixed(1)}%` : "—"}
                </td>
                <td className="py-2 pr-3 text-paper">
                  {b.realized !== null ? `${b.realized.toFixed(1)}%` : "—"}
                  <span className="text-muted text-xs">
                    {" "}
                    ({b.wins}–{b.losses})
                  </span>
                </td>
                <td className="py-2 text-right text-muted">{b.n}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="text-[11px] text-muted leading-relaxed mt-3">
          <span className="text-paper font-bold">What we show you:</span> the win%
          stamped on today&apos;s picks is the <span className="text-paper">We show</span>{" "}
          column, not the raw model number — a guarded 2-step fit maps each raw claim
          to the fitted value from this table (adopted Nov 30, 2026, fitted on
          n={cal.fit?.n ?? cal.n} graded picks; the fit is pinned until a future
          optimizer pass adopts a refit). The raw model numbers still
          drive our gates and grading; only the display is calibrated.
        </p>
        <p className="text-[11px] text-muted leading-relaxed mt-3">
          † Small sample (n&lt;30) — one hot or cold week swings it; a band that
          size proves nothing either way. Overall across these picks the model
          claimed {cal.meanPredicted !== null ? `${cal.meanPredicted.toFixed(1)}%` : "—"}{" "}
          on average and realized {cal.realized !== null ? `${cal.realized.toFixed(1)}%` : "—"}.
          Computed from the same results tracker as everything on this page
          (scripts/build-calibration.py) — the numbers reproduce or they don&apos;t ship.
        </p>
      </div>
    </div>
  );
}

const regimeRules = (betsAnalyzed: number) => [
  ["Recalibrated Oct 16", `${betsAnalyzed} bets analyzed — confidence tiers fixed, stars sharpened`],
  ["Quantified edge", "Every play states its edge as a number. No number, no grid spot"],
  ["Workhorse tier", "Conf-3 is the primary tier (54%); conf-4 is star-quality only"],
  ["Sharpened stars", "★ only for NHL/NFL ML & spread — 74% hit rate"],
];

/**
 * Leans Ledger (optimization #106, 2026-12-11): every graded lean,
 * row by row, so the tally members see on /picks and the homepage
 * ties out like everything else on this page. Deliberately fenced
 * off below the main record — leans are sub-bar plays graded in
 * their own record, never counted above.
 */
function LeansLedger({
  rows,
  tally: t,
  archive = false,
}: {
  rows: LeansRow[];
  tally: LeansTally;
  archive?: boolean;
}) {
  if (rows.length === 0 && !archive) {
    if (!RECORD_FLIPPED) return null;
    return (
      <p id="leans" className="mt-12 scroll-mt-24 text-xs text-muted">
        📌 Leans Ledger: 0-0 in 2027 — first graded lean lands here; the
        2026 ledger is in the archive tab.
      </p>
    );
  }
  return (
    <div id={archive ? "archive-leans" : "leans"} className="mt-12 scroll-mt-24">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
        <span className="text-xs font-bold uppercase tracking-[0.3em] text-gold">
          📌 Leans Ledger{archive ? " · 2026 archive" : ""}
        </span>
        <span className="text-sm text-muted">
          {t.wins}-{t.losses}
          {t.pushes > 0 ? `-${t.pushes}` : ""}{" "}
          {archive ? "final 2026" : RECORD_FLIPPED ? "in 2027" : "all-time"} ·{" "}
          {fmtUnits2(t.units)}
        </span>
      </div>
      <p className="text-xs text-muted mb-4 max-w-2xl">
        The day&apos;s strongest sub-bar leans, graded at their published
        prices (1u flat). Separate from the main record above — leans never
        count in it, and it never borrows their wins.
      </p>
      <div className="card overflow-hidden border-gold/20">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.2em] text-muted border-b border-line bg-white/[0.02]">
                <th className="text-left p-3.5">Date</th>
                <th className="text-left p-3.5">Game</th>
                <th className="text-left p-3.5">Play</th>
                <th className="text-left p-3.5">Price</th>
                <th className="text-left p-3.5">Result</th>
                <th className="text-right p-3.5">Units</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, i) => (
                <tr
                  key={`${row.date}|${row.game}|${row.play}|${i}`}
                  className="border-b border-line/50 last:border-0 hover:bg-white/[0.02] transition-colors"
                >
                  <td className="p-3.5 text-muted text-xs whitespace-nowrap">{row.date}</td>
                  <td className="p-3.5 font-bold">
                    {row.game}
                    {row.final && (
                      <span className="block text-muted font-normal text-xs mt-0.5">{row.final}</span>
                    )}
                  </td>
                  <td className="p-3.5 whitespace-nowrap">{row.play}</td>
                  <td className="p-3.5 text-muted text-xs whitespace-nowrap">{row.price}</td>
                  <td className="p-3.5"><ResultBadge result={row.result} /></td>
                  <td
                    className={`p-3.5 text-right whitespace-nowrap font-bold ${
                      row.units > 0 ? "text-emerald-400" : row.units < 0 ? "text-red-400" : "text-zinc-400"
                    }`}
                  >
                    {fmtUnits2(row.units)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

/** Longshot Ledger rows — current epoch, or the frozen 2026 archive. */
function LongshotLedger({
  rows,
  tally: t,
  archive = false,
}: {
  rows: LongshotEntry[];
  tally: LongshotTally;
  archive?: boolean;
}) {
  if (rows.length === 0 && !archive) return null;
  const sorted = [...rows].sort((a, b) => (a.date < b.date ? 1 : -1));
  return (
    <div id={archive ? "archive-longshot" : "longshot"} className="mt-12 scroll-mt-24">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1 mb-2">
        <span className="text-xs font-bold uppercase tracking-[0.3em] text-gold">
          🎯 Longshot Ledger{archive ? " · 2026 archive" : ""}
        </span>
        <span className="text-sm text-muted">
          {t.wins}-{t.losses}
          {t.pushes > 0 ? `-${t.pushes}` : ""}{" "}
          {archive ? "final 2026" : RECORD_FLIPPED ? "in 2027" : "all-time"} ·{" "}
          {fmtUnits2(t.units)}
          {t.biggest !== null ? ` · biggest +${t.biggest}` : ""}
        </span>
      </div>
      <p className="text-xs text-muted mb-4 max-w-2xl">
        One +300-or-longer shot a day, graded at its published price (1u
        flat). Separate from the main record — longshots never count in it.
      </p>
      <div className="card overflow-hidden border-gold/20">
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="text-[10px] uppercase tracking-[0.2em] text-muted border-b border-line bg-white/[0.02]">
                <th className="text-left p-3.5">Date</th>
                <th className="text-left p-3.5">Game</th>
                <th className="text-left p-3.5">Play</th>
                <th className="text-left p-3.5">Price</th>
                <th className="text-left p-3.5">Result</th>
              </tr>
            </thead>
            <tbody>
              {sorted.map((row, i) => (
                <tr
                  key={`${row.date}|${row.game}|${row.play}|${i}`}
                  className="border-b border-line/50 last:border-0 hover:bg-white/[0.02] transition-colors"
                >
                  <td className="p-3.5 text-muted text-xs whitespace-nowrap">{row.date}</td>
                  <td className="p-3.5 font-bold">
                    {row.game}
                    {row.final && (
                      <span className="block text-muted font-normal text-xs mt-0.5">{row.final}</span>
                    )}
                  </td>
                  <td className="p-3.5 whitespace-nowrap">{row.play}</td>
                  <td className="p-3.5 text-muted text-xs whitespace-nowrap">{row.price}</td>
                  <td className="p-3.5"><ResultBadge result={row.result} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

export default function RecordTabs({
  rec,
  analytics,
  clvByPick,
  calibration,
  leansRows,
  leansTally,
  archiveLeansRows,
  archiveLeansTally,
  longshotRows,
  longshotTally,
  archiveLongshotRows,
  archiveLongshotTally,
  archivedBankroll,
}: {
  rec: TrackRecord;
  analytics: RecordAnalytics;
  clvByPick?: Record<string, ClvMovement>;
  calibration: CalibrationData;
  leansRows: LeansRow[];
  leansTally: LeansTally;
  archiveLeansRows: LeansRow[];
  archiveLeansTally: LeansTally;
  longshotRows: LongshotEntry[];
  longshotTally: LongshotTally;
  archiveLongshotRows: LongshotEntry[];
  archiveLongshotTally: LongshotTally;
  archivedBankroll: number | null;
}) {
  const [tab, setTab] = useState<Tab>("all");
  // #archive-2026 links (homepage, ★ strip, reset notice) land on the
  // archive tab, not the top of the 2027 record.
  useEffect(() => {
    if (RECORD_FLIPPED && window.location.hash === "#archive-2026") {
      setTab("archive");
    }
  }, []);
  const optStart = rec.optimizedStartDate ?? "2026-10-16";
  // Current epoch only on the main tab — after the Jan 1, 2027 flip the
  // 2026 picks render under the archive tab, never in the headline.
  const allPicks = rec.picks.filter(
    (x) => x.result !== "Pending" && x.date >= RECORD_START
  );
  const archivePicks = rec.picks.filter(
    (x) => x.result !== "Pending" && inArchive2026(x.date)
  );
  const optPicks = rec.picks.filter((x) => x.date >= optStart);
  // Live graded count in the recalibrated regime — the "bets analyzed"
  // number, derived from the same record this page renders (never a
  // hardcode; the 359 it replaced was a pre-reset leftover).
  const optGraded = optPicks.filter((x) => x.result !== "Pending").length;
  const shown =
    tab === "archive" ? archivePicks : tab === "opt" ? optPicks : allPicks;
  const t = tally(shown);

  return (
    <div>
      <p className="text-xs font-bold uppercase tracking-[0.3em] text-gold mb-2">Verified results only</p>
      <h1 className="font-display text-4xl sm:text-5xl mb-1">
        TRACK <span className="gold-text">RECORD</span>
      </h1>
      <p className="text-muted text-sm mb-6">
        Every pick verified against final scores · identical picks across editions counted once
      </p>

      <div className="mb-8 max-w-3xl">
        <RecordResetNotice variant="record" />
      </div>

      <div className="inline-flex rounded-full border border-line bg-white/[0.03] p-1 mb-8">
        {(RECORD_FLIPPED
          ? ([
              ["all", "2027 record"],
              ["archive", "2026 archive"],
            ] as [Tab, string][])
          : ([
              ["all", "All-time"],
              ["opt", "Optimized"],
            ] as [Tab, string][])
        ).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`px-5 py-2 rounded-full text-sm font-bold transition-all ${
              tab === id ? "bg-gold text-black shadow" : "text-muted hover:text-white"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {tab === "opt" && (
        <div className="mb-8">
          <div className="flex items-center gap-2 mb-3">
            <span className="text-xs font-bold uppercase tracking-[0.3em] text-gold">Recalibrated regime</span>
            <span className="text-[11px] text-muted">since {optStart} · {optGraded} bets analyzed</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            {regimeRules(optGraded).map(([title, desc]) => (
              <div key={title} className="card p-4 border-gold/20">
                <div className="font-bold text-sm text-gold mb-1">{title}</div>
                <div className="text-xs text-muted leading-relaxed">{desc}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="mb-2 flex items-baseline gap-3">
        <span className="font-display text-5xl sm:text-6xl">
          <span className="text-emerald-400">{t.w}</span>
          <span className="text-muted">–</span>
          <span className="text-red-400">{t.l}</span>
          {t.p > 0 && (<><span className="text-muted">–</span><span className="text-zinc-400">{t.p}</span></>)}
        </span>
        {t.pct !== null && <span className="text-gold font-display text-2xl">{t.pct}%</span>}
      </div>
      <p className="text-xs text-muted mb-2">
        {tab === "archive"
          ? `Archived baseline · ${ARCHIVE_2026.rangeLabel} · frozen, never rewritten`
          : tab === "all"
            ? RECORD_FLIPPED
              ? "Current record since Jan 1, 2027"
              : `All-time record since ${rec.startDate}`
            : "Picks under the optimized selection rules"}
      </p>
      <BeatCloseLine picks={shown} />

      <div id={tab === "archive" ? "archive-2026" : undefined} className="scroll-mt-24">
        <UnitsBand analytics={analytics} archive={tab === "archive"} />
      </div>
      {tab !== "archive" && (
        <>
          <TrajectoryChart analytics={analytics} />
          <ResultsCalendar days={analytics.days} picks={allPicks} />
        </>
      )}

      <div className="mb-8 max-w-2xl">
        <StatCards t={t} />
        <WinBar t={t} />
      </div>

      <Featured picks={shown} />
      <SegmentTables analytics={analytics} archive={tab === "archive"} />
      <CalibrationSection cal={calibration} />
      <PickTable picks={shown} clvByPick={clvByPick} />
      {tab === "archive" ? (
        <>
          <LeansLedger rows={archiveLeansRows} tally={archiveLeansTally} archive />
          <LongshotLedger
            rows={archiveLongshotRows}
            tally={archiveLongshotTally}
            archive
          />
          {archivedBankroll !== null && (
            <p className="mt-12 text-sm text-muted">
              💵 Paper bankroll, 2026 archive:{" "}
              <span className="text-paper font-bold">
                ${archivedBankroll.toFixed(2)}
              </span>{" "}
              final (started $1,000, $10 flat per card pick) — the 2027
              bankroll restarted at $1,000 on Jan 1.
            </p>
          )}
        </>
      ) : (
        <>
          <LeansLedger rows={leansRows} tally={leansTally} />
          {RECORD_FLIPPED && (
            <LongshotLedger rows={longshotRows} tally={longshotTally} />
          )}
        </>
      )}

      {rec.note && <p className="text-xs text-muted mt-4 max-w-2xl">{rec.note}</p>}
      <p className="text-xs text-muted mt-4">Analysis for entertainment purposes — not financial advice.</p>
    </div>
  );
}
