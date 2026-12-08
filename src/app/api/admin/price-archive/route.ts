import { NextRequest, NextResponse } from "next/server";
import { auth } from "@/lib/auth";
import { getPriceSnapshots } from "@/lib/odds";

const ADMIN = (process.env.ADMIN_EMAIL || "").toLowerCase();

/**
 * Admin read-out of one ET day's per-refresh price archive
 * (A-SHADOW-1 capture prerequisite, Dec 8, 2026).
 * GET /api/admin/price-archive?date=YYYY-MM-DD
 *   -> { date, refreshes: [{ fetchedAt, events, pinnacleEvents, books }] }
 * Summaries only — the full rows stay in Redis for the shadow scanner.
 * `books` counts, per bookmaker key, how many of the refresh's events
 * carry that book, so Caesars/Pinnacle coverage per refresh is visible
 * at a glance. Date defaults to today in America/New_York.
 * Same auth as /api/admin/clv: Bearer PICKS_UPDATE_SECRET or the
 * ADMIN_EMAIL session.
 */
async function authorized(req: NextRequest): Promise<boolean> {
  const secret = req.headers.get("authorization")?.replace("Bearer ", "");
  if (secret && secret === process.env.PICKS_UPDATE_SECRET) return true;
  const session = await auth();
  return !!session?.user?.email && session.user.email.toLowerCase() === ADMIN;
}

function todayInNewYork(): string {
  return new Date().toLocaleDateString("en-CA", {
    timeZone: "America/New_York",
  });
}

export async function GET(req: NextRequest) {
  if (!(await authorized(req)))
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  const raw = req.nextUrl.searchParams.get("date");
  let date = todayInNewYork();
  if (raw !== null) {
    // Strict YYYY-MM-DD plus a real calendar date (rejects 2026-13-40).
    const parsed = /^\d{4}-\d{2}-\d{2}$/.test(raw) ? new Date(`${raw}T12:00:00Z`) : null;
    if (!parsed || Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== raw)
      return NextResponse.json({ error: "invalid date; use YYYY-MM-DD" }, { status: 400 });
    date = raw;
  }
  const snapshots = await getPriceSnapshots(date);
  const refreshes = snapshots.map((s) => {
    const books: Record<string, number> = {};
    let pinnacleEvents = 0;
    for (const row of s.rows) {
      for (const key of Object.keys(row.books)) {
        books[key] = (books[key] || 0) + 1;
        if (key === "pinnacle") pinnacleEvents++;
      }
    }
    return { fetchedAt: s.fetchedAt, events: s.rows.length, pinnacleEvents, books };
  });
  return NextResponse.json({ date, refreshes });
}
