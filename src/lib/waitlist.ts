import { Redis } from "@upstash/redis";

/**
 * Beta waitlist (fix-now batch, Dec 10 2026): access requests from
 * signed-in nonmembers and strangers, stored server-side only.
 *
 * Redis sorted set `moyline:waitlist` (member = lowercased email,
 * score = request timestamp) so requests dedupe and stay ordered.
 * No email is sent on signup — member emails are paused, and this
 * list is only read when spots open. Never expose it publicly.
 */

const WAITLIST_KEY = "moyline:waitlist";

function getRedis(): Redis | null {
  const url = (process.env.UPSTASH_REDIS_REST_URL || "").trim();
  const token = (process.env.UPSTASH_REDIS_REST_TOKEN || "").trim();
  if (!url || !token) return null;
  return new Redis({ url, token });
}

/** Add an email to the waitlist. Returns false when storage is unavailable. */
export async function addToWaitlist(email: string): Promise<boolean> {
  const redis = getRedis();
  if (!redis) return false;
  try {
    await redis.zadd(WAITLIST_KEY, {
      score: Date.now(),
      member: email.trim().toLowerCase(),
    });
    return true;
  } catch {
    return false;
  }
}
