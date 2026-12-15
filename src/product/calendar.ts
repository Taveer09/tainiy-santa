export type CalendarRoom = {
  id: string; title: string; exchangeDate: string | null; drawDate?: string | null; timezone?: string;
};

export type CalendarLabels = {
  draw: string; exchange: string; timeZone: string;
};

const TEXT_ENCODER = new TextEncoder();

export function calendarDay(value: string | null | undefined): string | null {
  if (!value || !/^[1-9]\d{3}-\d{2}-\d{2}$/.test(value)) return null;
  const date = new Date(value + "T00:00:00Z");
  if (Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== value) return null;
  return value.replaceAll("-", "");
}

export function safeTimeZone(value: string | null | undefined): string {
  if (!value || value.length > 80 || !/^[A-Za-z0-9_+\-/]+$/.test(value)) return "Asia/Almaty";
  try {
    new Intl.DateTimeFormat("en-GB", { timeZone: value });
    return value;
  } catch { return "Asia/Almaty"; }
}

function escapeCalendarText(value: string): string {
  return value.replace(/\\/g, "\\\\").replace(/\r\n|\r|\n/g, "\\n")
    .replace(/([,;])/g, "\\$1").replace(/[\u0000-\u001f\u007f]/g, "");
}

export function foldCalendarLine(value: string): string {
  let byteLength = 0;
  let folded = "";
  for (const codePoint of value) {
    const next = TEXT_ENCODER.encode(codePoint).length;
    if (byteLength + next > 75) {
      folded += "\r\n ";
      byteLength = 1;
    }
    folded += codePoint;
    byteLength += next;
  }
  return folded;
}

export async function makeRoomCalendar(
  room: CalendarRoom, labels: CalendarLabels, now = new Date(),
): Promise<string | null> {
  const draw = calendarDay(room.drawDate);
  const exchange = calendarDay(room.exchangeDate);
  if (!draw && !exchange) return null;
  const digest = await crypto.subtle.digest("SHA-256", TEXT_ENCODER.encode("tainiy-santa-calendar:v1:" + room.id));
  const key = Array.from(new Uint8Array(digest).subarray(0, 16), b => b.toString(16).padStart(2, "0")).join("");
  const utcStamp = now.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}Z$/, "Z");
  const zone = safeTimeZone(room.timezone);
  const lines = [
    "BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Tainiy Santa//Room Calendar//EN", "CALSCALE:GREGORIAN",
  ];
  for (const [kind, day, title] of [["draw", draw, labels.draw], ["exchange", exchange, labels.exchange]]) {
    if (!day) continue;
    lines.push(
      "BEGIN:VEVENT",
      "UID:" + key + "-" + kind + "@tainiy-santa.invalid",
      "DTSTAMP:" + utcStamp,
      "DTSTART;VALUE=DATE:" + day,
      "SUMMARY:" + escapeCalendarText(title + ": " + room.title),
      "DESCRIPTION:" + escapeCalendarText(labels.timeZone + ": " + zone),
      "END:VEVENT",
    );
  }
  // This is a download only. A calendar date never changes the application's room or draw state.
  lines.push("END:VCALENDAR");
  return lines.map(foldCalendarLine).join("\r\n") + "\r\n";
}
