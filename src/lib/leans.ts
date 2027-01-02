/**
 * Leans Ledger (2026-12-06, epoch E11): the graded record of the
 * published Leans tier — up to 3 ranked sub-bar plays per day, #1 being
 * the Best Lean. Kept in its OWN store, deliberately separate from the
 * combined track record: leans never count in the main record, and the
 * main record never borrows their wins. The 6:30am grader writes
 * entries here (and into the results tracker's Leans section) after
 * grading. Mirrors the Longshot Ledger (lib/longshot.ts) exactly.
 * SERVER-ONLY.
 */
import { Redis } from "@upstash/redis";

const LEDGER_KEY = "moyline:leans:ledger";

export interface LeansEntry {
  date: string; // YYYY-MM-DD (ET)
  game: string;
  play: string;
  price: string; // e.g. "+140 (DraftKings)" or "-110 (FanDuel)"
  result: "Win" | "Loss" | "Push" | "Pending";
  /** Rank within the day (1 = Best Lean / Play of the Day on empty-grid days). */
  rank?: number;
  bestLean?: boolean;
  final?: string;
  /** Grader-supplied units for this entry (flat 1u stake) when it has
   *  them. When present the tally uses it verbatim; otherwise units
   *  are computed from the price, exactly like the Longshot Ledger. */
  units?: number;
}

function cleanEnv(v: string | undefined): string {
  return (v || "").trim().replace(/^["']+|["']+$/g, "");
}

function getRedis(): Redis | null {
  try {
    const url = cleanEnv(process.env.UPSTASH_REDIS_REST_URL);
    const token = cleanEnv(process.env.UPSTASH_REDIS_REST_TOKEN);
    if (!url || !token) return null;
    return new Redis({ url, token });
  } catch {
    return null;
  }
}

export async function getLeansEntries(): Promise<LeansEntry[]> {
  try {
    const redis = getRedis();
    if (!redis) return [];
    const raw = await redis.get<string>(LEDGER_KEY);
    if (!raw) return [];
    const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
    if (!Array.isArray(parsed)) return [];
    return parsed as LeansEntry[];
  } catch {
    return [];
  }
}

/** Upsert by (date, normalized game+play) so grader re-runs are safe. */
export async function addLeansEntries(incoming: LeansEntry[]): Promise<number> {
  const redis = getRedis();
  if (!redis) throw new Error("Redis not configured");
  const existing = await getLeansEntries();
  const key = (e: LeansEntry) =>
    `${e.date}|${e.game.toLowerCase().trim()}|${e.play.toLowerCase().trim()}`;
  const map = new Map(existing.map((e) => [key(e), e]));
  for (const e of incoming) map.set(key(e), e);
  const all = [...map.values()].sort((a, b) => a.date.localeCompare(b.date) || (a.rank ?? 99) - (b.rank ?? 99));
  await redis.set(LEDGER_KEY, JSON.stringify(all));
  return all.length;
}

/** Numeric American odds from a price string like "+140 (DraftKings)". */
export function leansOdds(price: string): number | null {
  const m = price.match(/([+-]\d{2,4})/);
  return m ? Number(m[1]) : null;
}

export interface LeansTally {
  played: number;
  wins: number;
  losses: number;
  pushes: number;
  pending: number;
  units: number; // flat 1u: win pays odds/100, loss −1, push 0
}

/** Units for one entry (flat 1u) — grader-supplied verbatim when
 *  present, otherwise computed from the published price. Shared by
 *  the tally and the /track-record Leans Ledger rows (#106) so the
 *  rows a member sums always tie to the tally. */
export function leansEntryUnits(e: LeansEntry): number {
  if (e.result === "Pending") return 0;
  if (typeof e.units === "number" && Number.isFinite(e.units)) return e.units;
  const odds = leansOdds(e.price);
  if (e.result === "Win") {
    return odds !== null ? (odds > 0 ? odds / 100 : 100 / Math.abs(odds)) : 0;
  }
  if (e.result === "Loss") return -1;
  return 0;
}

export function leansTally(entries: LeansEntry[]): LeansTally {
  let wins = 0;
  let losses = 0;
  let pushes = 0;
  let pending = 0;
  let units = 0;
  for (const e of entries) {
    if (e.result === "Win") wins++;
    else if (e.result === "Loss") losses++;
    else if (e.result === "Push") pushes++;
    else pending++;
    units += leansEntryUnits(e);
  }
  return {
    played: wins + losses + pushes,
    wins,
    losses,
    pushes,
    pending,
    units: Math.round(units * 100) / 100,
  };
}
