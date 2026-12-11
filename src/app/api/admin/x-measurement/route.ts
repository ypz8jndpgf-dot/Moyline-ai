import { NextResponse } from "next/server";
import { timingSafeEqual } from "node:crypto";
import { fetchExchangeMeasurement } from "@/lib/odds";

export const dynamic = "force-dynamic";
// 8 upstream calls with pacing; give the function room beyond the default.
export const maxDuration = 120;

function cleanEnv(v: string | undefined): string {
  let s = (v || "").trim();
  const eq = s.indexOf("=");
  if (eq > 0 && /^[A-Z][A-Z0-9_]{2,}$/.test(s.slice(0, eq))) s = s.slice(eq + 1).trim();
  return s.replace(/^["']+|["']+$/g, "");
}

/**
 * X-SHADOW measurement pull (Dec 11, 2026). POST only — it spends
 * ~24 Odds API credits (8 in-season sports x 3 markets x us_ex region)
 * fetching Novig/ProphetX prices server-side, where ODDS_API_KEY lives
 * (Vercel sensitive env, unreadable via API). Returns raw pulls +
 * quota before/after to the caller; nothing is merged into the board
 * or archive. Auth: PICKS_UPDATE_SECRET Bearer, fail-closed — the same
 * pattern as /api/picks/update. No caller input is accepted.
 */
export async function POST(req: Request) {
  const secret = cleanEnv(process.env.PICKS_UPDATE_SECRET);
  if (!secret) {
    return NextResponse.json(
      { ok: false, error: "PICKS_UPDATE_SECRET not configured" },
      { status: 500 }
    );
  }
  const provided = Buffer.from(req.headers.get("authorization") || "");
  const expected = Buffer.from(`Bearer ${secret}`);
  if (provided.length !== expected.length || !timingSafeEqual(provided, expected)) {
    return NextResponse.json({ ok: false, error: "Unauthorized" }, { status: 401 });
  }
  try {
    const result = await fetchExchangeMeasurement();
    return NextResponse.json(result, {
      status: result.ok ? 200 : 409,
      headers: { "Cache-Control": "no-store" },
    });
  } catch (e) {
    return NextResponse.json(
      { ok: false, error: e instanceof Error ? e.message : "measurement pull failed" },
      { status: 500 }
    );
  }
}
