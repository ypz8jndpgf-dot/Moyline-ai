/**
 * The Odds API client + server-side caching + opening-line snapshots.
 * SERVER-ONLY: imports fs/path. Never import from client components —
 * use ./odds-shared for types and pure helpers.
 *
 * Quota discipline (free tier = 500 req/month):
 * - In-memory cache with TTL (default 30 min) so repeated renders don't refetch.
 * - Last-good snapshot persisted to /data/odds-cache.json for cold starts.
 * - Quota guard: stops refreshing when x-requests-remaining drops below 50.
 * - Opening lines: first time an event is seen, its lines are stored in
 *   /data/opening-lines.json and treated as the opening snapshot forever.
 */
import type { OddsEvent } from "./odds-shared";
import { promises as fs } from "fs";
import path from "path";
import { gzipSync, gunzipSync } from "node:zlib";
import { Redis } from "@upstash/redis";

const API_BASE = "https://api.the-odds-api.com/v4";

/**
 * Sport tiers (user direction, 2026-11-02: "suppress lesser sports and
 * more frequent pulls for majors" — and never approach the quota limit).
 * - FULL_SPORTS: everything the board carries, pulled on the full
 *   refreshes (2x daily). Lesser soccer (La Liga, Bundesliga, Ligue 1,
 *   Brazil) was dropped entirely — MLS + EPL + UCL carry soccer.
 * - MAJOR_SPORTS: the big leagues, pulled two extra times a day via
 *   /api/refresh?scope=majors, merged into the snapshot (never replacing
 *   the other sports). NCAAB joined the majors when its season opened.
 * - SPORT_SEASONS keeps out-of-season leagues from burning credits on
 *   empty pulls (MLB in November, WNBA in winter, ...).
 */
const FULL_SPORTS = [
  "americanfootball_nfl",
  "americanfootball_ncaaf",
  "basketball_nba",
  "basketball_ncaab",
  "icehockey_nhl",
  "baseball_mlb",
  "basketball_wnba",
  "soccer_usa_mls",
  "soccer_epl",
  "soccer_uefa_champs_league",
];

const MAJOR_SPORTS = [
  "americanfootball_nfl",
  "americanfootball_ncaaf",
  "basketball_nba",
  "basketball_ncaab",
  "icehockey_nhl",
];

/** ET months (1-12) in which a sport has games worth pulling. */
const SPORT_SEASONS: Record<string, number[]> = {
  americanfootball_nfl: [9, 10, 11, 12, 1, 2],
  americanfootball_ncaaf: [8, 9, 10, 11, 12, 1],
  basketball_nba: [10, 11, 12, 1, 2, 3, 4, 5, 6],
  basketball_ncaab: [11, 12, 1, 2, 3, 4],
  icehockey_nhl: [10, 11, 12, 1, 2, 3, 4, 5, 6],
  baseball_mlb: [3, 4, 5, 6, 7, 8, 9, 10],
  basketball_wnba: [5, 6, 7, 8, 9, 10],
  soccer_usa_mls: [2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12],
  soccer_epl: [8, 9, 10, 11, 12, 1, 2, 3, 4, 5],
  soccer_uefa_champs_league: [9, 10, 11, 12, 1, 2, 3, 4, 5, 6],
};

function currentETMonth(): number {
  return Number(
    new Date().toLocaleDateString("en-US", {
      timeZone: "America/New_York",
      month: "numeric",
    })
  );
}

function inSeason(sport: string, month = currentETMonth()): boolean {
  const months = SPORT_SEASONS[sport];
  return !months || months.includes(month);
}

const BOOKS = ["draftkings", "fanduel", "betmgm", "williamhill_us"];

// Pinnacle (key "pinnacle") is the SHARP ANCHOR, not a book members bet
// at: fetched from the EU region (Pinnacle offers no US odds), merged
// into the snapshot so CLV / no-vig work can read it — but never shown
// as a board column (board.ts BOOK_ORDER) and never counted as a best
// price (alerts.ts skips it). Added 2026-11-30.
const PINNACLE_BOOK = "pinnacle";

// Conservative mode: at 75% of quota used, slash burn rate to the majors
// at 2 books / 2 markets. Hard stop at 99% — serve cache, zero API calls.
// Percentage-based so it adapts to any plan tier (20K, 100K, etc.)
const CONSERVATIVE_SPORTS = MAJOR_SPORTS;
const CONSERVATIVE_BOOKS = ["draftkings", "fanduel"];
const CONSERVATIVE_MARKETS = "h2h,spreads";
export const QUOTA_CONSERVATIVE_PCT = 0.75;
const QUOTA_HARD_STOP_PCT = 0.99;

function getConfig() {
  // Sanitize the key: Vercel dashboard pastes sometimes include whitespace or quotes.
  const rawKey = process.env.ODDS_API_KEY || "";
  const apiKey = rawKey.trim().replace(/^["']+|["']+$/g, "").replace(/\s+/g, "");
  return {
    apiKey,
    // An explicit ODDS_SPORTS env wins as-is; otherwise the tiered
    // default list, season-filtered so off-season leagues cost nothing.
    sports: process.env.ODDS_SPORTS
      ? process.env.ODDS_SPORTS.split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      : FULL_SPORTS.filter((s) => inSeason(s)),
    ttlMin: Number(process.env.ODDS_CACHE_TTL_MIN || 15),
  };
}

/** Sports for a refresh scope: the full board list, or just the majors. */
export function sportsForScope(scope: "full" | "majors"): string[] {
  const { sports } = getConfig();
  if (scope === "majors") {
    return MAJOR_SPORTS.filter((s) => inSeason(s) && sports.includes(s));
  }
  return sports;
}

// ---------------------------------------------------------------------------
// In-memory cache (per server instance)
// ---------------------------------------------------------------------------
interface CacheEntry {
  fetchedAt: number;
  events: OddsEvent[];
}

let memCache: CacheEntry | null = null;
let quotaRemaining: number | null = null;

// ---------------------------------------------------------------------------
// Durable snapshot in Upstash Redis: serverless instances each have their own
// memory and an ephemeral/read-only filesystem, so the mem/file caches alone
// leave cold instances with an empty board (Ask MoyAI 503s). refreshOdds
// mirrors every successful fetch here; cache-only readers fall back to it.
// ---------------------------------------------------------------------------
const ODDS_CACHE_KEY = "moyline:odds:cache";
const OPENINGS_KEY = "moyline:odds:openings";
const QUOTA_KEY = "moyline:odds:quota";

// Per-day price archive (2026-11-30): one gzipped snapshot per ET day
// in Redis, 200-day TTL — the backtest record for Candidate A / CLV
// work. Written on every successful non-conservative refresh (the
// latest refresh of the day wins); skipped in conservative mode so a
// degraded 2-book snapshot never overwrites the day's full board.
const ARCHIVE_PREFIX = "moyline:odds:archive:";
const ARCHIVE_TTL_SECONDS = 200 * 24 * 60 * 60; // 200 days

/** ET calendar day (YYYY-MM-DD, America/New_York) containing a timestamp. */
function etDay(fetchedAt: number): string {
  return new Date(fetchedAt).toLocaleDateString("en-CA", {
    timeZone: "America/New_York",
  });
}

/** Redis key for one ET day's price archive (YYYY-MM-DD, America/New_York). */
function archiveKeyFor(fetchedAt: number): string {
  return ARCHIVE_PREFIX + etDay(fetchedAt);
}

/**
 * Quota state is shared through Redis (like the snapshot), not just
 * module memory: serverless instances are per-request, so an in-memory
 * quotaUsed leaves cold instances unable to enforce the guard until
 * after their first fetch. Every API response refreshes the stored
 * state; refreshOdds loads it before deciding anything.
 */
interface QuotaState {
  used: number;
  remaining: number;
  at: number;
}

async function saveQuotaState(): Promise<void> {
  if (quotaUsed === null || quotaRemaining === null) return;
  try {
    const redis = getRedis();
    if (!redis) return;
    const state: QuotaState = { used: quotaUsed, remaining: quotaRemaining, at: Date.now() };
    await redis.set(QUOTA_KEY, JSON.stringify(state));
  } catch {
    /* best-effort */
  }
}

async function loadQuotaState(): Promise<void> {
  try {
    const redis = getRedis();
    if (!redis) return;
    const raw = await redis.get<string>(QUOTA_KEY);
    if (!raw) return;
    const parsed = (typeof raw === "string" ? JSON.parse(raw) : raw) as QuotaState;
    if (typeof parsed?.used === "number" && typeof parsed?.remaining === "number") {
      quotaUsed = parsed.used;
      quotaRemaining = parsed.remaining;
    }
  } catch {
    /* best-effort */
  }
}

/** Shared quota state for other Odds API consumers (e.g. Cheatsheet). */
export async function getQuotaState(): Promise<{
  used: number;
  remaining: number;
  pct: number;
} | null> {
  if (quotaUsed === null || quotaRemaining === null) await loadQuotaState();
  if (quotaUsed === null || quotaRemaining === null) return null;
  const total = quotaUsed + quotaRemaining;
  return {
    used: quotaUsed,
    remaining: quotaRemaining,
    pct: total > 0 ? quotaUsed / total : 0,
  };
}

function getRedis(): Redis | null {
  try {
    const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
    const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
    if (!url || !token) return null;
    return new Redis({ url, token });
  } catch {
    return null;
  }
}

interface OddsSnapshot {
  fetchedAt: number;
  events: OddsEvent[];
}

async function writeOddsSnapshot(fetchedAt: number, events: OddsEvent[]): Promise<void> {
  try {
    const redis = getRedis();
    if (!redis) return;
    await redis.set(ODDS_CACHE_KEY, JSON.stringify({ fetchedAt, events }));
  } catch {
    /* best-effort — mem/file caches still serve warm instances */
  }
}

async function archiveOddsSnapshot(fetchedAt: number, events: OddsEvent[]): Promise<boolean> {
  try {
    const redis = getRedis();
    if (!redis) return false;
    const payload = Buffer.from(
      gzipSync(JSON.stringify({ fetchedAt, events }))
    ).toString("base64");
    await redis.set(archiveKeyFor(fetchedAt), payload, { ex: ARCHIVE_TTL_SECONDS });
    return true;
  } catch {
    /* best-effort — the live snapshot is unaffected */
    return false;
  }
}

/**
 * Read one day's archived snapshot (ET date YYYY-MM-DD) for backtests.
 * Null when the day was never archived or the payload is unreadable.
 */
export async function getArchivedOdds(date: string): Promise<OddsSnapshot | null> {
  try {
    const redis = getRedis();
    if (!redis) return null;
    const raw = await redis.get<string>(ARCHIVE_PREFIX + date);
    if (!raw) return null;
    const parsed = JSON.parse(
      gunzipSync(Buffer.from(raw, "base64")).toString("utf8")
    ) as OddsSnapshot;
    if (!parsed || !Array.isArray(parsed.events)) return null;
    return parsed;
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------
// Per-refresh price archive (A-SHADOW-1 prerequisite, Dec 8, 2026): the
// per-day archive above keeps only the day's LAST refresh, but the
// shadow grades its flags against the snapshot in force at each brief
// edition — so every non-conservative refresh ALSO writes a compact
// per-event price record under its own key:
//   moyline:odds:prices:<ET day>:<fetchedAt ms>
// Rows strip display titles (sport/book names are stable keys) to stay
// near the registered ~75–95 KB/day gzipped target. The Pinnacle
// anchor rides along as just another book key, so anchor coverage per
// refresh is directly countable by any reader. Same 200-day TTL.
// ---------------------------------------------------------------------------
const PRICE_ARCHIVE_PREFIX = "moyline:odds:prices:";

export interface PriceRow {
  id: string;
  sport: string;
  commence: string;
  home: string;
  away: string;
  /** book key -> market key -> outcomes (name, american price, point?) */
  books: Record<
    string,
    Record<string, { name: string; price: number; point?: number }[]>
  >;
}

export interface PriceSnapshot {
  fetchedAt: number;
  rows: PriceRow[];
}

function toPriceRows(events: OddsEvent[]): PriceRow[] {
  return events.map((e) => {
    const books: PriceRow["books"] = {};
    for (const bm of e.bookmakers || []) {
      const markets: PriceRow["books"][string] = {};
      for (const m of bm.markets || []) {
        markets[m.key] = (m.outcomes || []).map((o) => ({
          name: o.name,
          price: o.price,
          ...(o.point !== undefined ? { point: o.point } : {}),
        }));
      }
      books[bm.key] = markets;
    }
    return {
      id: e.id,
      sport: e.sport_key,
      commence: e.commence_time,
      home: e.home_team,
      away: e.away_team,
      books,
    };
  });
}

async function archiveRefreshPrices(
  fetchedAt: number,
  events: OddsEvent[]
): Promise<{ ok: boolean; bytes: number }> {
  try {
    const redis = getRedis();
    if (!redis) return { ok: false, bytes: 0 };
    const snapshot: PriceSnapshot = { fetchedAt, rows: toPriceRows(events) };
    const payload = Buffer.from(gzipSync(JSON.stringify(snapshot))).toString(
      "base64"
    );
    await redis.set(
      `${PRICE_ARCHIVE_PREFIX}${etDay(fetchedAt)}:${fetchedAt}`,
      payload,
      { ex: ARCHIVE_TTL_SECONDS }
    );
    return { ok: true, bytes: payload.length };
  } catch {
    /* best-effort — the live snapshot is unaffected */
    return { ok: false, bytes: 0 };
  }
}

/** All per-refresh price snapshots archived on one ET day, oldest first. */
export async function getPriceSnapshots(date: string): Promise<PriceSnapshot[]> {
  try {
    const redis = getRedis();
    if (!redis) return [];
    const keys = await redis.keys(`${PRICE_ARCHIVE_PREFIX}${date}:*`);
    const out: PriceSnapshot[] = [];
    for (const key of keys) {
      const raw = await redis.get<string>(key);
      if (!raw) continue;
      const parsed = JSON.parse(
        gunzipSync(Buffer.from(raw, "base64")).toString("utf8")
      ) as PriceSnapshot;
      if (parsed && Array.isArray(parsed.rows)) out.push(parsed);
    }
    return out.sort((a, b) => a.fetchedAt - b.fetchedAt);
  } catch {
    return [];
  }
}

/**
 * The price snapshot in force at a moment: the latest refresh at or
 * before `ts`, searching ts's ET day then the day before (a 7am brief
 * edition reads the 5am refresh; a just-after-midnight read reaches
 * back to the prior evening's).
 */
export async function getPriceSnapshotAt(ts: number): Promise<PriceSnapshot | null> {
  const all = [
    ...(await getPriceSnapshots(etDay(ts - 24 * 3600 * 1000))),
    ...(await getPriceSnapshots(etDay(ts))),
  ];
  let best: PriceSnapshot | null = null;
  for (const s of all) {
    if (s.fetchedAt <= ts && (!best || s.fetchedAt > best.fetchedAt)) best = s;
  }
  return best;
}

async function readOddsSnapshot(): Promise<OddsSnapshot | null> {
  try {
    const redis = getRedis();
    if (!redis) return null;
    const raw = await redis.get<string>(ODDS_CACHE_KEY);
    if (!raw) return null;
    const parsed = (typeof raw === "string" ? JSON.parse(raw) : raw) as OddsSnapshot;
    if (!parsed || !Array.isArray(parsed.events)) return null;
    return parsed;
  } catch {
    return null;
  }
}

async function loadOpenings(): Promise<Record<string, OpeningBook>> {
  try {
    const redis = getRedis();
    if (redis) {
      const raw = await redis.get<string>(OPENINGS_KEY);
      if (raw) {
        const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
        if (parsed && typeof parsed === "object") {
          return parsed as Record<string, OpeningBook>;
        }
      }
    }
  } catch {
    /* fall through to file */
  }
  return readJson<Record<string, OpeningBook>>(OPENING_FILE, {});
}

async function saveOpenings(openings: Record<string, OpeningBook>): Promise<void> {
  await writeJson(OPENING_FILE, openings);
  try {
    const redis = getRedis();
    if (redis) await redis.set(OPENINGS_KEY, JSON.stringify(openings));
  } catch {
    /* best-effort */
  }
}
let quotaUsed: number | null = null;

export function getQuotaRemaining() {
  return quotaRemaining;
}

export function getQuotaUsed() {
  return quotaUsed;
}

function quotaTotal(): number | null {
  if (quotaRemaining !== null && quotaUsed !== null) {
    return quotaRemaining + quotaUsed;
  }
  return null;
}

function isConservative(): boolean {
  const total = quotaTotal();
  if (total === null || quotaUsed === null) return false;
  return quotaUsed / total >= QUOTA_CONSERVATIVE_PCT;
}

function isHardStop(): boolean {
  const total = quotaTotal();
  if (total === null || quotaUsed === null) return false;
  return quotaUsed / total >= QUOTA_HARD_STOP_PCT;
}

// ---------------------------------------------------------------------------
// File helpers (best-effort; serverless filesystems are ephemeral —
// documented in README; swap in KV/Postgres for durable production)
// ---------------------------------------------------------------------------
const DATA_DIR = path.join(process.cwd(), "data");
const CACHE_FILE = path.join(DATA_DIR, "odds-cache.json");
const OPENING_FILE = path.join(DATA_DIR, "opening-lines.json");

async function readJson<T>(file: string, fallback: T): Promise<T> {
  try {
    const raw = await fs.readFile(file, "utf8");
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

async function writeJson(file: string, data: unknown): Promise<void> {
  try {
    await fs.mkdir(path.dirname(file), { recursive: true });
    await fs.writeFile(file, JSON.stringify(data), "utf8");
  } catch {
    /* ephemeral filesystem — ignore */
  }
}

// ---------------------------------------------------------------------------
// Fetch + refresh
// ---------------------------------------------------------------------------
export interface RefreshResult {
  events: OddsEvent[];
  fetchedAt: number;
  fromCache: boolean;
  sportsRefreshed: string[];
  quotaRemaining: number | null;
  error?: string;
  conservativeMode?: boolean;
  scope?: "full" | "majors";
  /** Events in the snapshot carrying a Pinnacle bookmaker (EU anchor). */
  pinnacleEvents?: number;
  /** True when this refresh wrote the per-day price archive to Redis. */
  archived?: boolean;
  archiveKey?: string;
  /** True when this refresh wrote its per-refresh price archive record. */
  priceArchived?: boolean;
  /** Base64 payload size of the per-refresh price record (bytes). */
  priceArchiveBytes?: number;
}

async function fetchSport(
  sport: string,
  apiKey: string,
  opts?: { books?: string[]; markets?: string; daysFrom?: string; regions?: string }
): Promise<{ events: OddsEvent[]; remaining: number | null }> {
  const url =
    `${API_BASE}/sports/${sport}/odds/?` +
    new URLSearchParams({
      apiKey,
      regions: opts?.regions || "us",
      markets: opts?.markets || "h2h,spreads,totals",
      oddsFormat: "american",
      bookmakers: (opts?.books || BOOKS).join(","),
      dateFormat: "iso",
      daysFrom: opts?.daysFrom || "1",
    });
  const res = await fetch(url, { cache: "no-store" });
  const remainingHeader = res.headers.get("x-requests-remaining");
  const usedHeader = res.headers.get("x-requests-used");
  const remaining = remainingHeader ? Number(remainingHeader) : null;
  if (usedHeader) quotaUsed = Number(usedHeader);
  if (remaining !== null) quotaRemaining = remaining;
  if (usedHeader || remaining !== null) void saveQuotaState();
  if (!res.ok) {
    throw new Error(`Odds API ${res.status} for ${sport}`);
  }
  const events = (await res.json()) as OddsEvent[];
  return { events, remaining };
}

export async function refreshOdds(
  force = false,
  scope: "full" | "majors" = "full"
): Promise<RefreshResult> {
  const { apiKey, sports, ttlMin } = getConfig();
  const now = Date.now();

  // Enforce the quota guard from the shared Redis state, so a cold
  // instance that has never fetched still knows where the quota stands.
  await loadQuotaState();

  if (!apiKey) {
    return {
      events: memCache?.events || (await readJson<OddsEvent[]>(CACHE_FILE, [])),
      fetchedAt: memCache?.fetchedAt || 0,
      fromCache: true,
      sportsRefreshed: [],
      quotaRemaining,
      error: "ODDS_API_KEY is not set — showing cached data only.",
    };
  }

  if (!force && memCache && now - memCache.fetchedAt < ttlMin * 60 * 1000) {
    return {
      events: memCache.events,
      fetchedAt: memCache.fetchedAt,
      fromCache: true,
      sportsRefreshed: [],
      quotaRemaining,
    };
  }

  if (isHardStop()) {
    const cached = memCache?.events || (await readJson<OddsEvent[]>(CACHE_FILE, []));
    return {
      events: cached,
      fetchedAt: memCache?.fetchedAt || 0,
      fromCache: true,
      sportsRefreshed: [],
      quotaRemaining,
      error: `Quota guard: ${quotaUsed} used — serving cache.`,
    };
  }

  // Conservative mode: burn rate protection at 75% quota used.
  // A majors-scope refresh pulls only the major leagues and MERGES them
  // into the current snapshot; a full refresh replaces the board.
  const conservative = isConservative();
  const sportsToFetch = conservative
    ? CONSERVATIVE_SPORTS.filter((s) => inSeason(s))
    : scope === "majors"
      ? sportsForScope("majors")
      : sports;
  const fetchOpts = conservative
    ? { books: CONSERVATIVE_BOOKS, markets: CONSERVATIVE_MARKETS, daysFrom: "1" }
    : { daysFrom: "1" };

  const allEvents: OddsEvent[] = [];
  const refreshed: string[] = [];
  let lastError: string | undefined;

  for (const sport of sportsToFetch) {
    try {
      const { events, remaining } = await fetchSport(sport, apiKey, fetchOpts);
      if (remaining !== null) quotaRemaining = remaining;
      allEvents.push(...events);
      refreshed.push(sport);
    } catch (e) {
      lastError = e instanceof Error ? e.message : String(e);
    }
    await new Promise((r) => setTimeout(r, 250));
  }

  // Pinnacle anchor (EU region — Pinnacle offers no US odds): one extra
  // call per fetched sport, merged into the snapshot by event id so the
  // sharp price rides along for CLV / no-vig work. Skipped in
  // conservative mode (quota protection) — the anchor is nice-to-have,
  // never worth quota. A failed EU fetch never fails the refresh.
  if (!conservative) {
    for (const sport of sportsToFetch) {
      try {
        const { events: euEvents } = await fetchSport(sport, apiKey, {
          books: [PINNACLE_BOOK],
          regions: "eu",
          daysFrom: "1",
        });
        const byId = new Map(allEvents.map((e) => [e.id, e]));
        for (const eu of euEvents) {
          const target = byId.get(eu.id);
          if (!target) continue;
          for (const bm of eu.bookmakers || []) {
            if (!target.bookmakers.some((b) => b.key === bm.key)) {
              target.bookmakers.push(bm);
            }
          }
        }
      } catch {
        /* anchor is best-effort */
      }
      await new Promise((r) => setTimeout(r, 250));
    }
  }

  if (allEvents.length > 0) {
    let finalEvents = allEvents;
    if (scope === "majors" && !conservative) {
      // Merge: keep every non-major event from the current snapshot,
      // replace the majors with the fresh pulls.
      const snap = await readOddsSnapshot();
      const base =
        snap?.events || (await readJson<OddsEvent[]>(CACHE_FILE, []));
      const fetchedKeys = new Set(refreshed);
      finalEvents = [
        ...base.filter((e) => !fetchedKeys.has(e.sport_key)),
        ...allEvents,
      ];
    }
    memCache = { fetchedAt: now, events: finalEvents };
    await writeJson(CACHE_FILE, finalEvents);
    await writeOddsSnapshot(now, finalEvents);
    // Observable proof the two new pipelines ran: how many events carry
    // the Pinnacle anchor, and whether the per-day archive write landed.
    const pinnacleEvents = finalEvents.filter((e) =>
      (e.bookmakers || []).some((b) => b.key === PINNACLE_BOOK)
    ).length;
    let archived = false;
    if (!conservative) archived = await archiveOddsSnapshot(now, finalEvents);
    let priceArchived = false;
    let priceArchiveBytes = 0;
    if (!conservative) {
      const pa = await archiveRefreshPrices(now, finalEvents);
      priceArchived = pa.ok;
      priceArchiveBytes = pa.bytes;
    }
    console.log(
      `[refresh] pinnacleEvents=${pinnacleEvents} archived=${archived} priceArchived=${priceArchived} priceBytes=${priceArchiveBytes} archiveKey=${archiveKeyFor(now)}`
    );
    await snapshotOpenings(finalEvents);
    return {
      events: finalEvents,
      fetchedAt: now,
      fromCache: false,
      sportsRefreshed: refreshed,
      quotaRemaining,
      error: lastError,
      conservativeMode: conservative,
      scope,
      pinnacleEvents,
      archived,
      archiveKey: archiveKeyFor(now),
      priceArchived,
      priceArchiveBytes,
    };
  }

  return {
    events: await readJson<OddsEvent[]>(CACHE_FILE, []),
    fetchedAt: now,
    fromCache: false,
    sportsRefreshed: refreshed,
    quotaRemaining,
    error: lastError,
    conservativeMode: conservative,
    scope,
  };
}

export async function getOdds(): Promise<RefreshResult> {
  // Cost discipline (user's call, 2026-10-22): page loads and other readers
  // serve the shared Redis snapshot for free while it's under ~20h old, so
  // the only Odds API spend is the scheduled daily refresh (plus a forced
  // /api/refresh). If the snapshot is missing or older than that, fall
  // through to a live fetch — self-healing if a scheduled refresh fails.
  const SNAPSHOT_MAX_AGE_MS = 20 * 60 * 60 * 1000;
  const snap = await readOddsSnapshot();
  if (snap && snap.events.length > 0 && Date.now() - snap.fetchedAt < SNAPSHOT_MAX_AGE_MS) {
    memCache = { fetchedAt: snap.fetchedAt, events: snap.events };
    return {
      events: snap.events,
      fetchedAt: snap.fetchedAt,
      fromCache: true,
      sportsRefreshed: [],
      quotaRemaining,
    };
  }
  return refreshOdds(false);
}

/**
 * Cache-only read: returns whatever's in memory/disk cache without ever
 * hitting the API. For playground features (Builder, Lab) that don't need
 * fresh lines — saves credits and works even when the API is down.
 */
export async function getOddsCached(): Promise<RefreshResult> {
  if (memCache) {
    return {
      events: memCache.events,
      fetchedAt: memCache.fetchedAt,
      fromCache: true,
      sportsRefreshed: [],
      quotaRemaining,
    };
  }
  const snap = await readOddsSnapshot();
  if (snap && snap.events.length > 0) {
    memCache = { fetchedAt: snap.fetchedAt, events: snap.events };
    return {
      events: snap.events,
      fetchedAt: snap.fetchedAt,
      fromCache: true,
      sportsRefreshed: [],
      quotaRemaining,
    };
  }
  const events = await readJson<OddsEvent[]>(CACHE_FILE, []);
  return {
    events,
    fetchedAt: 0,
    fromCache: true,
    sportsRefreshed: [],
    quotaRemaining,
  };
}

// ---------------------------------------------------------------------------
// Opening-line snapshots: first-seen lines per event become the "open"
// ---------------------------------------------------------------------------
export type OpeningBook = Record<
  string,
  Record<string, Record<string, { price: number; point?: number }>>
>;

async function snapshotOpenings(events: OddsEvent[]) {
  const openings = await loadOpenings();
  let changed = false;
  for (const ev of events) {
    if (!openings[ev.id]) {
      const snap: OpeningBook = {};
      for (const bm of ev.bookmakers) {
        snap[bm.key] = {};
        for (const m of bm.markets) {
          snap[bm.key][m.key] = {};
          for (const o of m.outcomes) {
            snap[bm.key][m.key][o.name] = { price: o.price, point: o.point };
          }
        }
      }
      openings[ev.id] = snap;
      changed = true;
    }
  }
  if (changed) await saveOpenings(openings);
}

export async function getOpenings(): Promise<Record<string, OpeningBook>> {
  return loadOpenings();
}

// ---------------------------------------------------------------------------
// X-SHADOW measurement pull (Dec 11, 2026): one-off us_ex exchange
// (Novig/ProphetX) fetch for the measurement plan in
// workspace/research_notes/edge-sweep-20261210/. Runs server-side because
// ODDS_API_KEY is a Vercel sensitive env var, unreadable via API from
// outside. Fixed sports/books/markets — no caller input reaches the
// upstream URL. Results are returned to the caller only: never merged
// into the board snapshot, never archived, never shown to members.
// Quota guardrail mirrors the plan: abort at >=75% used or <500 left.
// A 10-minute Redis cooldown prevents accidental double-spend on retry.
// ---------------------------------------------------------------------------
const EXCHANGE_BOOKS = ["novig", "prophetx"];
const X_MEASUREMENT_COOLDOWN_KEY = "moyline:x-measurement:last-pull";

export interface ExchangeMeasurementResult {
  ok: boolean;
  error?: string;
  fetchedAt: number;
  sports: string[];
  quotaBefore: { used: number; remaining: number; pct: number } | null;
  quotaAfter: { used: number; remaining: number; pct: number } | null;
  pulls: Record<string, OddsEvent[] | { error: string }>;
}

export async function fetchExchangeMeasurement(): Promise<ExchangeMeasurementResult> {
  const fetchedAt = Date.now();
  const { apiKey, sports } = getConfig();
  const empty: ExchangeMeasurementResult = {
    ok: false,
    fetchedAt,
    sports,
    quotaBefore: null,
    quotaAfter: null,
    pulls: {},
  };
  if (!apiKey) return { ...empty, error: "ODDS_API_KEY is not set" };

  await loadQuotaState();
  const quotaBefore = await getQuotaState();
  if (!quotaBefore) {
    return { ...empty, error: "quota state unknown — refusing to spend blind" };
  }
  if (quotaBefore.pct >= QUOTA_CONSERVATIVE_PCT || quotaBefore.remaining < 500) {
    return {
      ...empty,
      quotaBefore,
      error: `quota guardrail: ${(quotaBefore.pct * 100).toFixed(1)}% used, ${quotaBefore.remaining} remaining`,
    };
  }

  // Cooldown lock: one measurement pull per 10 minutes, fail-closed if
  // Redis is unavailable (a blind retry could double-spend 24 credits).
  const redis = getRedis();
  if (!redis) return { ...empty, quotaBefore, error: "Redis unavailable for cooldown lock" };
  try {
    const locked = await redis.set(X_MEASUREMENT_COOLDOWN_KEY, String(fetchedAt), {
      nx: true,
      ex: 600,
    });
    if (!locked) {
      return { ...empty, quotaBefore, error: "cooldown: a measurement pull ran within 10 minutes" };
    }
  } catch {
    return { ...empty, quotaBefore, error: "cooldown lock failed" };
  }

  const pulls: ExchangeMeasurementResult["pulls"] = {};
  for (const sport of sports) {
    try {
      const { events } = await fetchSport(sport, apiKey, {
        books: EXCHANGE_BOOKS,
        regions: "us_ex",
        markets: "h2h,spreads,totals",
        daysFrom: "1",
      });
      pulls[sport] = events;
    } catch (e) {
      pulls[sport] = { error: e instanceof Error ? e.message : String(e) };
    }
    await new Promise((r) => setTimeout(r, 250));
  }
  await saveQuotaState();
  const quotaAfter = await getQuotaState();
  return { ok: true, fetchedAt, sports, quotaBefore, quotaAfter, pulls };
}
