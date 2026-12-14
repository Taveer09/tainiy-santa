import assert from "node:assert/strict";
import { test } from "node:test";
import { calendarDay, makeRoomCalendar, safeTimeZone } from "../src/product/calendar.ts";

const labels = { draw: "Жеребьёвка", exchange: "Обмен подарками", timeZone: "Часовой пояс комнаты" };
const date = new Date("2027-12-13T19:29:32Z");
const room = {
  id: "0192032e-0000-4175-862a-03c82d2cd1aa",
  title: "Отдел «Разработка — қыс»;\r\n🧤".repeat(5),
  drawDate: "2027-12-14", exchangeDate: "2027-12-25", timezone: "Asia/Almaty",
  pair: "not for export", invite: "not an invitation", recipient: "private participant",
};

test("both civil dates stay all-day, independent of the exporting time zone", async () => {
  const ics = await makeRoomCalendar(room, labels, date);
  assert.match(ics, /^BEGIN:VCALENDAR\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20271214\r\n/);
  assert.match(ics, /DTSTART;VALUE=DATE:20271225\r\n/);
  assert.equal(ics.match(/DTSTAMP:20271213T192932Z/g).length, 2);
  assert.match(ics, /Asia\/Almaty/);
  assert.ok(ics.endsWith("END:VCALENDAR\r\n"));
  assert.equal(ics.split("\r\n").some(line => Buffer.byteLength(line, "utf8") > 75), false);
  assert.equal(await makeRoomCalendar(room, labels, date), ics);
  assert.deepEqual(
    (await makeRoomCalendar(room, labels, new Date("2027-12-15T08:00:00Z"))).match(/^UID:.+$/gm), ics.match(/^UID:.+$/gm),
  );
});

test("calendar exports only the group title, dates and time zone", async () => {
  const ics = await makeRoomCalendar(room, labels, date);
  const unfolded = ics.replace(/\r\n /g, "");
  assert.ok(unfolded.includes(String.raw`\;\n🧤`));
  for (const secret of [room.id, room.pair, room.invite, room.recipient]) assert.ok(!unfolded.includes(secret));
  assert.doesNotMatch(unfolded, /\r\nATTENDEE[:;]/);
});

test("unknown dates stay missing, and invalid or offset time zones fall back", async () => {
  for (const noDay of [null, "", "2027-02-29", "2027-12-1", "2027-12-25T00:00:00Z"]) assert.equal(calendarDay(noDay), null);
  assert.equal(calendarDay("2028-02-29"), "20280229");
  for (const badZone of ["+05:00", "Bad/Zone", "UTC\r\nATTENDEE:a"]) assert.equal(safeTimeZone(badZone), "Asia/Almaty");
  assert.equal(safeTimeZone("Asia/Oral"), "Asia/Oral");
  assert.equal(await makeRoomCalendar({ ...room, drawDate: null, exchangeDate: null }, labels), null);
  assert.equal((await makeRoomCalendar({ ...room, drawDate: null }, labels, date)).match(/BEGIN:VEVENT/g).length, 1);
});
