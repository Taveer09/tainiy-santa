import { createHash, randomUUID } from "node:crypto";
import type { RoomContext } from "../v2/core";

type Db = RoomContext["sql"];
type Refusal = "busy" | "quota" | "offline";
export type Reservation = { ok:false; reason:Refusal } | { ok:true; done:()=>Promise<void> };
const key = (scope:string) => createHash("sha256").update("gift-v2:" + scope).digest("hex");
const capacities = { memberDay:8, roomDay:20, allDay:40, allMinute:12 };
class BudgetClosed extends Error {}

// Reserve a physical outbound attempt, not a successful suggestion. A failed upstream
// call may have spent quota too. All windows follow the database clock (UTC).
export async function reserve(sql:Db, roomId:string, memberId:string):Promise<Reservation> {
  const actor = key(roomId + ":" + memberId);
  const ticket = randomUUID();
  const windows = [
    ["global:minute", true, capacities.allMinute],
    ["global:day", false, capacities.allDay],
    ["room:" + roomId, false, capacities.roomDay],
    ["member:" + actor, false, capacities.memberDay],
  ] as const;
  try {
    const leased = await sql.begin(async tx => {
      const lock = await tx`INSERT INTO game.ai_leases (actor_hash, ticket, expires)
        VALUES (${actor}, ${ticket}, now() + interval '15 seconds')
        ON CONFLICT (actor_hash) DO UPDATE SET ticket = excluded.ticket, expires = excluded.expires
        WHERE game.ai_leases.expires <= now() RETURNING ticket`;
      if (!lock.length) return false;
      for (const [scope, minute, cap] of windows) {
        const count = await tx`INSERT INTO game.rate_limits (key,hits,expires)
          VALUES (${key(scope)}, 1,
            CASE WHEN ${minute}::boolean THEN date_trunc('minute', now()) + interval '1 minute'
              ELSE (date_trunc('day', now() AT TIME ZONE 'UTC') + interval '1 day') AT TIME ZONE 'UTC' END)
          ON CONFLICT (key) DO UPDATE
            SET hits = CASE WHEN game.rate_limits.expires <= now() THEN 1 ELSE game.rate_limits.hits + 1 END,
                expires = excluded.expires
            WHERE game.rate_limits.expires <= now() OR game.rate_limits.hits < ${cap}::integer
          RETURNING hits`;
        if (!count.length) throw new BudgetClosed();
      }
      return true;
    });
    if (!leased) return { ok:false, reason:"busy" };
  } catch (error) {
    return { ok:false, reason:error instanceof BudgetClosed ? "quota" : "offline" };
  }
  return { ok:true, done:async () => {
    // A stale response must not delete a newer lease. A connection failure heals at expiry.
    await sql`DELETE FROM game.ai_leases WHERE actor_hash = ${actor} AND ticket = ${ticket}`.catch(() => undefined);
  } };
}
