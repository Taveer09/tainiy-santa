import assert from "node:assert/strict";
import { test } from "node:test";
import { DASHBOARD_COPY } from "../src/product/dashboard-copy.ts";
import { getRoomProgress, recentRoomPath, roomCalendarDays } from "../src/product/room-dashboard.ts";

const host = { id: "host", name: "Host", updated: null };
const guest = { id: "guest", name: "Guest", updated: null };
const room = {
  id: "00000000-0000-4000-a000-000000000001", title: "Test room", exchangeDate: "2030-01-02",
  budget: "", drawn: false, drawing: true, joining: true, host: true, recipient: null,
};

test("return-to-room bookmark accepts only the canonical relative path and never a token", () => {
  assert.equal(recentRoomPath(room.id), "/rooms/" + room.id);
  for (const value of [null, "", room.id + "#token=secret", room.id + "?mail=1", "javascript:alert(1)", "-".repeat(36), "/rooms/" + room.id]) {
    assert.equal(recentRoomPath(value), null);
  }
});

test("room progress distinguishes organizer and member and counts only saved timestamps", () => {
  assert.deepEqual(getRoomProgress(room, [host], host.id), { phase: "preparing", action: "invite", saved: 0, approved: 1, ownSaved: false });
  assert.equal(getRoomProgress(room, [host, guest], host.id).action, "wishlist");
  const members = [{ ...host, updated: "2030-01-01T04:00:00Z" }, guest];
  assert.deepEqual(getRoomProgress(room, members, host.id), { phase: "preparing", action: "prepare", saved: 1, approved: 2, ownSaved: true });
  assert.equal(getRoomProgress({ ...room, host: false }, members, guest.id).action, "wishlist");
  assert.equal(getRoomProgress({ ...room, host: false, drawing: false }, members, guest.id).phase, "inPerson");
  assert.equal(getRoomProgress({ ...room, host: false }, [{ ...host, updated: "x" }, { ...guest, updated: "x" }], guest.id).action, "letters");
});

test("server readiness alone advances the reveal and missing assignments never create a dead link", () => {
  const after = { ...room, drawn: true, recipient: guest };
  const locked = { sent: "pending", incoming: "pending", ready: false, revealed: false };
  assert.equal(getRoomProgress(after, [host, guest], host.id).action, "letter");
  assert.equal(getRoomProgress(after, [host, guest], host.id, locked).phase, "gifts");
  assert.equal(getRoomProgress(after, [host, guest], host.id, { ...locked, sent: "bought" }).action, "exchange");
  assert.equal(getRoomProgress(after, [host, guest], host.id, { ...locked, ready: true }).action, "reveal");
  assert.notEqual(getRoomProgress({ ...after, host: false }, [host, guest], host.id, { ...locked, ready: true }).action, "reveal");
  assert.equal(getRoomProgress(after, [host, guest], host.id, { ...locked, ready: true, revealed: true }).action, "shared");
  assert.equal(getRoomProgress({ ...after, recipient: null }, [host, guest], host.id).action, "letters");
  assert.equal(getRoomProgress({ ...after, recipient: null, revealed: true }, [host, guest], host.id).action, "letters");
});

test("room calendar uses the room's civil day even across UTC midnight or a DST change", () => {
  const instant = new Date("2026-12-31T20:00:00.000Z");
  assert.equal(roomCalendarDays("2027-01-01", "Asia/Oral", instant), 0);
  assert.equal(roomCalendarDays("2027-01-01", "Europe/London", instant), 1);
  assert.equal(roomCalendarDays("2027-03-29", "Europe/London", new Date("2027-03-28T00:00:00Z")), 1);
  assert.equal(roomCalendarDays("2027-02-30", "UTC", instant), null);
  assert.equal(roomCalendarDays("2027-01-01", "Invalid/Zone", instant), null);
});

test("all dashboard labels have matching keys and substitution fields in RU, KK and EN", () => {
  const source = DASHBOARD_COPY.ru;
  for (const locale of ["kk", "en"]) {
    assert.deepEqual(Object.keys(DASHBOARD_COPY[locale]), Object.keys(source));
    for (const key of Object.keys(source)) {
      assert.ok(DASHBOARD_COPY[locale][key].length > 0, key);
      assert.deepEqual(DASHBOARD_COPY[locale][key].match(/\{[a-z]+\}/g), source[key].match(/\{[a-z]+\}/g), key);
    }
  }
});
