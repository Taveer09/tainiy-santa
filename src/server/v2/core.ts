import type { NextRequest } from "next/server";
import type { roomsDatabase } from "../rooms-db";
import { hashToken } from "../token";

type RoomsDb = ReturnType<typeof roomsDatabase>;

/** Only built by the authenticated room dispatcher. Never decoded from the request. */
export type RoomContext = {
  sql: RoomsDb;
  request: NextRequest;
  roomId: string;
  me: {
    id: string;
    name: string;
    host: boolean;
    title: string;
    exchangeDate: string | null;
    drawDate: string | null;
    timezone: string;
    budget: string;
    drawing: boolean;
    joining: boolean;
    drawn_at: Date | null;
    revealed_at: Date | null;
  };
  action: string;
  target?: string;
  tail?: string;
  body: unknown;
};

/** Shared across instances. No raw IP, room ID, session token or name as a database key. */
export async function takeLimit(sql: RoomsDb, scope: string, max: number, seconds: number): Promise<boolean> {
  if (!Number.isSafeInteger(max) || max < 1 || !Number.isSafeInteger(seconds) || seconds < 1)
    throw new RangeError("Bad rate limit");
  const [limit] = await sql`
    insert into game.rate_limits (key,hits,expires)
    values (${hashToken(scope)},1,now()+make_interval(secs => ${seconds}::integer))
    on conflict(key) do update set
      hits=case when game.rate_limits.expires <= now() then 1 else least(game.rate_limits.hits+1,${max + 1}) end,
      expires=case when game.rate_limits.expires <= now() then excluded.expires else game.rate_limits.expires end
    returning hits
  `;
  return limit.hits <= max;
}

export class BodyTooLarge extends Error {}

/** Content-Length can be absent or misleading. Apply the same byte limit while consuming the stream. */
export async function roomBody(request: NextRequest, limit = 48_000): Promise<unknown> {
  if (!request.body) return undefined;
  if (Number(request.headers.get("content-length")) > limit) throw new BodyTooLarge();
  const reader = request.body.getReader();
  const decoder = new TextDecoder();
  let size = 0, text = "";
  try {
    for (;;) {
      const chunk = await reader.read();
      if (chunk.done) break;
      size += chunk.value.byteLength;
      if (size > limit) {
        void reader.cancel().catch(() => {});
        throw new BodyTooLarge();
      }
      text += decoder.decode(chunk.value, { stream: true });
    }
  } finally {
    reader.releaseLock();
  }
  text += decoder.decode();
  return text.length ? JSON.parse(text) : undefined;
}

export function validZone(value: string) {
  try {
    new Intl.DateTimeFormat("en", { timeZone: value }).format(0);
    return /^(?:UTC|[A-Za-z_+-]+(?:\/[A-Za-z0-9_+-]+)+)$/.test(value);
  } catch {
    return false;
  }
}
