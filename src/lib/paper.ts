import { Redis } from "@upstash/redis";
import { mergeKey, normalizeGame } from "./card-utils";
import { RECORD_START, RECORD_FLIPPED } from "./record-epoch";

/** Virtual bankroll start and flat stake per paper bet. */
export const PAPER_START = 1000;
export const PAPER_STAKE = 10;

export type PaperStatus = "open" | "win" | "loss" | "push";

export type PaperSource = "card" | "backpage" | "longshot";

export interface PaperBet {
  id: string;
  date: string; // card date (YYYY-MM-DD)
  game: string;
  play: string;
  price: string; // as listed, e.g. "-110"
  odds: number; // parsed american odds
  stake: number;
  status: PaperStatus;
  pnl: number | null; // settled profit/loss, null while open
  placed_at: string;
  settled_at?: string;
  source: PaperSource; // "card" = main card, "backpage" = admin-only backpage tab
  market?: string; // "spread" | "total" | "ml" | "prop" — stored so settlement
  // can tell a prop "Over 20.5 rushing yards" from a game total "Over 38.5"
  // on the same game (mergeKey collision, 2026-11-16).
}

function redis() {
  return new Redis({
    url: process.env.UPSTASH_REDIS_REST_URL!,
    token: process.env.UPSTASH_REDIS_REST_TOKEN!,
  });
}

const BANKROLL_KEY = "moyline:paper:bankroll";
const BETS_KEY = "moyline:paper:bets";
/** Frozen final 2026 bankroll, snapshotted at the Jan 1, 2027 flip
 *  before BANKROLL_KEY resets to PAPER_START. Bets are never deleted;
 *  the archive is the pre-2027 rows plus this number. */
const ARCHIVE_BANKROLL_KEY = "moyline:paper:bankroll:2026-archive";

/** Profit on a winning stake at american odds. */
export function profitFor(odds: number, stake: number): number {
  if (odds > 0) return (stake * odds) / 100;
  return (stake * 100) / Math.abs(odds);
}

/** Extract american odds from a price string like "-110 (FanDuel)" or "+470".
 *
 * Takes the last signed number, not the first number-like token: prop/total
 * price strings can carry digits in the line itself ("o119.5 rush+rec yds
 * (-115)", "Under 48.5 (-110)"), where a naive first match would return the
 * line number (119, 48) instead of the odds.
 *
 * Book labels are stripped before matching: on 2026-10-25 a fractional price
 * "8/11 (bet365)" parsed as +365 — the digits of the book's name — crediting
 * +$36.50 instead of the true 8/11 profit (+$7.27). Fractional prices
 * ("8/11") are converted to American odds exactly (8/11 → -137.5). */
export function parseOdds(price: string): number | null {
  const cleaned = (price || "")
    .replace(/\([^)]*[a-zA-Z][^)]*\)/g, " ") // "(bet365)", "(FanDuel)" — labels, not prices
    .replace(/bet365/gi, " ");
  const frac = cleaned.match(/(\d+)\s*\/\s*(\d+)/);
  if (frac) {
    const ratio = parseInt(frac[1], 10) / parseInt(frac[2], 10);
    if (ratio > 0) {
      const american = ratio >= 1 ? ratio * 100 : -100 / ratio;
      return Math.round(american * 100) / 100;
    }
  }
  const matches = cleaned.match(/[+-]?\d{2,}/g);
  if (!matches || matches.length === 0) return null;
  const signed = matches.filter((m) => /^[+-]/.test(m));
  const n = parseInt(signed.length > 0 ? signed[signed.length - 1] : matches[matches.length - 1], 10);
  return isNaN(n) ? null : n;
}

export async function getBankroll(): Promise<number> {
  const v = await redis().get<number>(BANKROLL_KEY);
  if (v == null) {
    await redis().set(BANKROLL_KEY, PAPER_START);
    return PAPER_START;
  }
  return Number(v);
}

/** Final archived 2026 bankroll, or null before the flip snapshots it. */
export async function getArchivedBankroll(): Promise<number | null> {
  try {
    const v = await redis().get<number>(ARCHIVE_BANKROLL_KEY);
    return v == null ? null : Number(v);
  } catch {
    return null;
  }
}

export async function getBets(): Promise<PaperBet[]> {
  const bets = await redis().get<PaperBet[]>(BETS_KEY);
  return bets || [];
}

async function saveBets(bets: PaperBet[]): Promise<void> {
  await redis().set(BETS_KEY, bets);
}

/** Place paper bets for newly added card picks. Skips picks without parseable odds.
 *
 * Atomic via a single Lua script: appending the bets and reserving their stakes
 * from the bankroll happen together or not at all. This closes the 2026-10-11 7am
 * race, where a partial failure between the bets write and the bankroll
 * reservation left the bets OPEN with no stake reserved while the route reported
 * paper_bets_placed:0. Dedupe against existing bets happens inside the script, so
 * concurrent pushes can no longer double-place the same pick either.
 * Returns the bets that were actually added. */
export async function placePaperBets(
  picks: { game: string; play: string; price: string; status?: string | null; market?: string }[],
  date: string,
  source: PaperSource = "card"
): Promise<PaperBet[]> {
  // Epoch guard: a pre-2027 card re-pushed after the flip must not
  // reserve stakes from the fresh 2027 bankroll (its settlement is
  // epoch-neutralized, so the reservation would never come back).
  if (RECORD_FLIPPED && date < RECORD_START) return [];
  const r = redis();
  const now = new Date().toISOString();
  const seen = new Set<string>();
  const candidates: PaperBet[] = [];
  for (const p of picks) {
    // Voided picks (optimization #62) never enter the paper ledger — the
    // play was published in error and is dead. Corrected picks stay
    // placeable: they are live plays with a fixed line.
    if (p.status === "voided") continue;
    // Market rides along: without it a prop "Over 20.5 rushing yards"
    // merges into the game total's key and shadows it (2026-11-16).
    const key = mergeKey({ game: p.game, play: p.play, market: p.market });
    if (seen.has(key)) continue;
    seen.add(key);
    const odds = parseOdds(p.price || "");
    if (odds == null) continue;
    candidates.push({
      id: `${date}-${source}-${key}`.slice(0, 120),
      date,
      game: p.game,
      play: p.play,
      price: p.price,
      odds,
      stake: PAPER_STAKE,
      status: "open",
      pnl: null,
      placed_at: now,
      source,
      market: p.market,
    });
  }
  if (candidates.length === 0) return [];

  const script = `
    local raw = redis.call("GET", KEYS[1])
    local bets = {}
    if raw then bets = cjson.decode(raw) end
    local have = {}
    for _, b in ipairs(bets) do have[b.id] = true end
    local added = {}
    for _, c in ipairs(cjson.decode(ARGV[1])) do
      if not have[c.id] then
        bets[#bets + 1] = c
        added[#added + 1] = c
        have[c.id] = true
      end
    end
    if #added > 0 then
      redis.call("SET", KEYS[1], cjson.encode(bets))
      -- INCRBYFLOAT, not INCRBY: the bankroll routinely carries cents after
      -- settlements (e.g. 994.05), and INCRBY errors on non-integer values.
      redis.call("INCRBYFLOAT", KEYS[2], 0 - (tonumber(ARGV[2]) * #added))
    end
    return cjson.encode(added)
  `;
  const out = await r.eval(script, [BETS_KEY, BANKROLL_KEY], [
    JSON.stringify(candidates),
    String(PAPER_STAKE),
  ]);
  // Upstash Redis client auto-deserializes JSON responses — `out` is already
  // an object, not a string. Handle both to be safe.
  try {
    const placed = (typeof out === "string" ? JSON.parse(out) : out) as PaperBet[];
    return Array.isArray(placed) ? placed : [];
  } catch {
    return [];
  }
}

/**
 * Settle open paper bets against graded results.
 * grades: [{ game, play, result: "win" | "loss" | "push", market? }]
 * Matching order per bet (2026-11-16 mergeKey fix): (1) market-aware
 * mergeKey when both sides carry a market; (2) exact normalized
 * (game, play) text; (3) no-market mergeKey ONLY when exactly one grade
 * maps to that key. Step 3's ambiguity guard is what stops a prop
 * "Over 20.5 rushing yards" from settling on the game total's result
 * (or vice versa) when the grader sends grades without a market.
 * A bet that matches nothing stays open — never settle on a guess.
 */
export async function settlePaperBets(
  grades: { game: string; play: string; result: PaperStatus; market?: string }[]
): Promise<PaperBet[]> {
  const r = redis();
  const bets = (await r.get<PaperBet[]>(BETS_KEY)) || [];
  const gradeByMarketKey = new Map<string, PaperStatus>();
  const gradeByExactText = new Map<string, PaperStatus>();
  const gradeByKey = new Map<string, PaperStatus>();
  const keyCounts = new Map<string, number>();
  for (const g of grades) {
    if (g.market) gradeByMarketKey.set(mergeKey({ game: g.game, play: g.play, market: g.market }), g.result);
    gradeByExactText.set(
      `${normalizeGame(g.game)}|${g.play.trim().toLowerCase()}`,
      g.result
    );
    const k = mergeKey({ game: g.game, play: g.play });
    gradeByKey.set(k, g.result);
    keyCounts.set(k, (keyCounts.get(k) || 0) + 1);
  }
  const now = new Date().toISOString();
  let bankrollDelta = 0;
  let archiveDelta = 0;
  const settled: PaperBet[] = [];
  for (const b of bets) {
    if (b.status !== "open") continue;
    let result: PaperStatus | undefined;
    if (b.market) {
      result = gradeByMarketKey.get(mergeKey({ game: b.game, play: b.play, market: b.market }));
    }
    if (!result) {
      result = gradeByExactText.get(`${normalizeGame(b.game)}|${b.play.trim().toLowerCase()}`);
    }
    if (!result) {
      const k = mergeKey({ game: b.game, play: b.play });
      if (keyCounts.get(k) === 1) result = gradeByKey.get(k);
    }
    if (!result || result === "open") continue;
    b.status = result;
    b.settled_at = now;
    if (result === "win") {
      b.pnl = Math.round(profitFor(b.odds, b.stake) * 100) / 100;
      bankrollDelta += b.stake + b.pnl; // stake back + profit
    } else if (result === "loss") {
      b.pnl = -b.stake; // stake was already reserved
    } else {
      b.pnl = 0;
      bankrollDelta += b.stake; // stake back
    }
    settled.push(b);
    // A pre-epoch bet settling after the Jan 1, 2027 flip (a Dec 31
    // straggler) records its result on the archived ledger but must
    // not move the fresh 2027 bankroll — its stake was reserved from
    // the archived bankroll, which is frozen.
    if (RECORD_FLIPPED && b.date < RECORD_START) {
      const credit =
        result === "win" ? b.stake + (b.pnl ?? 0) : result === "push" ? b.stake : 0;
      bankrollDelta -= credit;
      archiveDelta += credit;
    }
  }
  if (settled.length > 0) {
    await r.set(BETS_KEY, bets);
    if (bankrollDelta !== 0) await r.incrbyfloat(BANKROLL_KEY, bankrollDelta);
    // Credit the frozen archive only if the flip actually snapshotted
    // it — never create the key from a lone straggler delta.
    if (archiveDelta !== 0) {
      const archived = await r.get<number>(ARCHIVE_BANKROLL_KEY);
      if (archived != null) {
        await r.incrbyfloat(ARCHIVE_BANKROLL_KEY, archiveDelta);
      }
    }
  }
  return settled;
}

/** Open bets for one card date, split by source. Lets push/seed responses
 *  distinguish "0 newly placed" (idempotent re-push — bets already exist)
 *  from "0 placed ever" (a real failure). The bare placed:0 count was
 *  misread as a placement outage for over a week (Oct 2026). */
export async function countOpenBetsForDate(
  date: string
): Promise<{ card: number; backpage: number; longshot: number }> {
  const bets = await getBets();
  let card = 0;
  let backpage = 0;
  let longshot = 0;
  for (const b of bets) {
    if (b.date !== date || b.status !== "open") continue;
    if (b.source === "backpage") backpage++;
    else if (b.source === "longshot") longshot++;
    else card++;
  }
  return { card, backpage, longshot };
}
