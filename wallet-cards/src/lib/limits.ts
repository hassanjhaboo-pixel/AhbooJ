// Simple counters to slow down abuse, kept in the login_throttle table.
// Server code only, no Next.js imports.
import { db } from './db.ts'

// True if this key is still under `max` uses in the last `windowMinutes`.
// Each call counts as one use. The window starts at the first use.
export async function underLimit(key: string, max: number, windowMinutes: number): Promise<boolean> {
  const [r] = await db()`
    INSERT INTO login_throttle (key, failures, locked_until, updated_at)
    VALUES (${key}, 1, now() + make_interval(mins => ${windowMinutes}), now())
    ON CONFLICT (key) DO UPDATE SET
      failures = CASE WHEN login_throttle.locked_until IS NULL OR login_throttle.locked_until < now() THEN 1 ELSE login_throttle.failures + 1 END,
      locked_until = CASE WHEN login_throttle.locked_until IS NULL OR login_throttle.locked_until < now()
                          THEN now() + make_interval(mins => ${windowMinutes}) ELSE login_throttle.locked_until END,
      updated_at = now()
    RETURNING failures
  `
  return (r.failures as number) <= max
}
