import { eq } from "drizzle-orm";
import type { Database } from "@/lib/db/connection";
import { rateLimits } from "@/lib/db/schema";
import { keyedHash } from "./crypto";
import { clientFingerprint } from "./http";

export class RateLimitError extends Error {
  constructor(public retryAfter: number) {
    super("Too many requests.");
  }
}

export function rateLimitKey(request: Request, action: string, subject = "") {
  return keyedHash(`${action}:${subject.toLowerCase()}:${clientFingerprint(request).rateKey}`);
}

export async function checkRateLimit(
  db: Database,
  key: string,
  limit: number,
  windowMs: number,
  now = new Date(),
) {
  const existing = await db.select().from(rateLimits).where(eq(rateLimits.key, key)).get();
  if (!existing || existing.resetAt <= now) {
    await db.insert(rateLimits)
      .values({ key, count: 1, resetAt: new Date(now.getTime() + windowMs) })
      .onConflictDoUpdate({
        target: rateLimits.key,
        set: { count: 1, resetAt: new Date(now.getTime() + windowMs) },
      })
      .run();
    return;
  }
  if (existing.count >= limit) {
    throw new RateLimitError(
      Math.max(1, Math.ceil((existing.resetAt.getTime() - now.getTime()) / 1000)),
    );
  }
  await db.update(rateLimits)
    .set({ count: existing.count + 1 })
    .where(eq(rateLimits.key, key))
    .run();
}
