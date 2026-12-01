import { Redis } from "@upstash/redis";
import type { OddsEvent } from "@/lib/odds-shared";

/**
 * Target-line alerts ("limit orders" for betting).
 * Users set a target line for a game/market; when the live line hits it,
 * they get a web push notification.
 */

export type LineAlert = {
  id: string;
  game: string; // normalized game key
  gameLabel: string; // display label
  market: "spread" | "total" | "moneyline" | "prop";
  side: string; // e.g. "Chiefs -3", "Over 47.5", or the team name for a moneyline; "Over"/"Under" for a prop
  target: number; // spread/total: the line to hit; moneyline: the American price to reach or beat; prop: the line to reach or beat
  direction: "at-or-better"; // line reaches target or better for the user
  // Prop alerts only (optimization #73): the player + parsed market the
  // target applies to. The checker resolves the live line from the same
  // board-props cache the Cheatsheet reads.
  player?: string;
  propMarket?: string; // internal market key (parseProp), e.g. "points"
  propLabel?: string; // display label, e.g. "Points" — push copy only
  created_at: string;
  triggered_at: string | null;
};

function getRedis(): Redis | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  return new Redis({ url, token });
}

function payout(american: number): number {
  return american > 0 ? american / 100 : 100 / Math.abs(american);
}

/**
 * Whether the current best line hits an alert's target. Moneylines are
 * true at-or-better: American prices order by payout, so reaching the
 * target price — or any better one — fires. Spreads and totals keep the
 * checker's long-standing exact-hit behavior. Props are at-or-better on
 * the LINE for the alert's side: `current` is the most favorable priced
 * line the checker found for that side — an Over fires at or below the
 * target (a lower number is the better bet), an Under at or above it.
 */
export function alertHitsTarget(
  alert: Pick<LineAlert, "market" | "target" | "side">,
  current: number
): boolean {
  if (alert.market === "moneyline") return current >= alert.target;
  if (alert.market === "prop") {
    return /under/i.test(alert.side)
      ? current >= alert.target - 1e-9
      : current <= alert.target + 1e-9;
  }
  return Math.abs(current - alert.target) < 0.01;
}

/** Best (highest-payout) current moneyline price for a team across every book. */
export function bestMoneylinePrice(event: OddsEvent, side: string): number | null {
  const normSide = side.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  let best: number | null = null;
  for (const book of event.bookmakers || []) {
    // Pinnacle is the sharp anchor, not a book members can bet at in
    // the US — never the "best price" a line alert fires on.
    if (book.key === "pinnacle") continue;
    for (const mkt of book.markets || []) {
      if (mkt.key !== "h2h") continue;
      for (const out of mkt.outcomes || []) {
        const name = out.name.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
        if (name !== normSide) continue;
        if (best === null || payout(out.price) > payout(best)) best = out.price;
      }
    }
  }
  return best;
}

const keyFor = (email: string) => `moyline:alerts:${email.toLowerCase()}`;

export async function getAlerts(email: string): Promise<LineAlert[]> {
  const redis = getRedis();
  if (!redis) return [];
  const raw = await redis.get(keyFor(email));
  if (!raw) return [];
  try {
    const alerts = (typeof raw === "string" ? JSON.parse(raw) : raw) as LineAlert[];
    return Array.isArray(alerts) ? alerts : [];
  } catch {
    return [];
  }
}

export async function saveAlerts(email: string, alerts: LineAlert[]): Promise<void> {
  const redis = getRedis();
  if (!redis) return;
  await redis.set(keyFor(email), JSON.stringify(alerts));
}

export async function addAlert(
  email: string,
  alert: Omit<LineAlert, "id" | "created_at" | "triggered_at">
): Promise<LineAlert> {
  const alerts = await getAlerts(email);
  const newAlert: LineAlert = {
    ...alert,
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    created_at: new Date().toISOString(),
    triggered_at: null,
  };
  alerts.push(newAlert);
  await saveAlerts(email, alerts);
  return newAlert;
}

export async function removeAlert(email: string, id: string): Promise<boolean> {
  const alerts = await getAlerts(email);
  const filtered = alerts.filter((a) => a.id !== id);
  if (filtered.length === alerts.length) return false;
  await saveAlerts(email, filtered);
  return true;
}

export async function markTriggered(email: string, id: string): Promise<void> {
  const alerts = await getAlerts(email);
  const alert = alerts.find((a) => a.id === id);
  if (alert && !alert.triggered_at) {
    alert.triggered_at = new Date().toISOString();
    await saveAlerts(email, alerts);
  }
}

/** Get all alerts across all users (for the checker cron). */
export async function getAllAlerts(): Promise<{ email: string; alerts: LineAlert[] }[]> {
  const redis = getRedis();
  if (!redis) return [];
  const keys = await redis.keys("moyline:alerts:*");
  const out: { email: string; alerts: LineAlert[] }[] = [];
  for (const k of keys) {
    const email = k.replace("moyline:alerts:", "");
    const alerts = await getAlerts(email);
    const pending = alerts.filter((a) => !a.triggered_at);
    if (pending.length > 0) {
      out.push({ email, alerts: pending });
    }
  }
  return out;
}
