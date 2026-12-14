import type { Classmate, RoomSummary } from "../contracts";
import type { ExchangeView } from "../exchange-contracts";

export const RECENT_ROOM_KEY = "santa:last-room";

export function recentRoomPath(value: string | null): string | null {
  // A bookmark, not a session credential. Storage is untrusted and never contributes
  // query strings, hashes, names or arbitrary destinations.
  return value && /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/.test(value)
    ? "/rooms/" + value : null;
}

export type ProgressExchange = {
  sent: ExchangeView["recipient"]["status"];
  incoming: ExchangeView["santa"]["status"];
  ready: boolean;
  revealed: boolean;
  totals?: ExchangeView["totals"];
};
export type RoomPhase = "preparing" | "inPerson" | "gifts" | "day" | "revealed";
export type RoomAction = "invite" | "prepare" | "wishlist" | "letter" | "exchange" | "reveal" | "shared" | "letters";

export function getRoomProgress(room: RoomSummary, members: Classmate[], ownId: string, exchange?: ProgressExchange) {
  // The roster exposes last-saved timestamps, not the number of non-empty lists.
  const saved = members.filter(member => !!member.updated).length;
  const ownSaved = members.some(member => member.id === ownId && !!member.updated);
  const revealed = Boolean(room.revealed || exchange?.revealed);
  const phase: RoomPhase = !room.drawing ? "inPerson" : revealed ? "revealed" :
    !room.drawn ? "preparing" : exchange?.ready ? "day" : "gifts";
  let action: RoomAction;

  if (room.drawing && room.drawn && !room.recipient) action = "letters";
  else if (phase === "revealed") action = "shared";
  else if (phase === "day" && room.host) action = "reveal";
  else if (room.drawing && room.drawn) {
    action = !exchange || exchange.sent === "pending" ? "letter" : "exchange";
  } else if (room.host && members.length < 2) action = "invite";
  else if (!ownSaved) action = "wishlist";
  else if (phase === "preparing" && room.host) action = "prepare";
  else action = "letters";

  return { phase, action, saved, approved: members.length, ownSaved };
}

const day = 86_400_000;
const dayKey = (y: string, m: string, d: string) => Date.parse(y + "-" + m + "-" + d + "T00:00:00Z");
export function roomCalendarDays(iso: string | null | undefined, zone: string | undefined, now: Date): number | null {
  if (!iso || !/^\d{4}-\d\d-\d\d$/.test(iso)) return null;
  const deadline = Date.parse(iso + "T00:00:00Z");
  if (!Number.isFinite(deadline) || new Date(deadline).toISOString().slice(0, 10) !== iso) return null;
  try {
    const parts = new Intl.DateTimeFormat("en-CA", {
      timeZone: zone || "Asia/Almaty", year: "numeric", month: "2-digit", day: "2-digit",
    }).formatToParts(now);
    const at = (name: string) => parts.find(part => part.type === name)?.value ?? "";
    const today = dayKey(at("year"), at("month"), at("day"));
    return Number.isFinite(today) ? Math.round((deadline - today) / day) : null;
  } catch { return null; }
}
