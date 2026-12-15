import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

/** Synthetic PGlite data and isolated, real room-scoped HTTP sessions only. */
export async function coreSmoke(origin, roomsDb) {
  async function call(route, expected, cookie = "", payload, method = payload === undefined ? "GET" : "POST") {
    const response = await fetch(origin + "/api/rooms/" + route, {
      method, headers: { origin, cookie, "content-type": "application/json", "idempotency-key": randomUUID() },
      body: payload === undefined ? undefined : JSON.stringify(payload),
    });
    assert.equal(response.status, expected, method + " " + route);
    assert.match(response.headers.get("cache-control"), /no-store/);
    return {
      data: await response.json(),
      cookie: response.headers.get("set-cookie")?.split(";")[0],
    };
  }
  const spec = {
    name: "Owner", title: "Winter", drawing: true, budget: "5 000 ₸", exchangeDate: "2032-01-02",
    drawDate: "2031-12-31", timezone: "Asia/Almaty",
  };
  await call("create", 400, "", { ...spec, drawDate: "2032-02-01" });
  await call("create", 400, "", { ...spec, timezone: "not/a/zone" });
  const host = await call("create", 200, "", spec);
  const room = host.data.room;
  const manage = (command, status = 200) => call(room + "/manage", status, host.cookie, command);
  const roster = cookie => call(room + "/class", 200, cookie).then(r => r.data);
  const { code } = (await manage()).data;
  const participants = [host];
  for (const name of ["Pine", "Snow", "Pear"]) {
    participants.push(await call("join", 200, "", { code, name }));
  }
  const [, pine, snow] = participants;
  const before = await roster(pine.cookie);
  assert.equal(before.room.drawDate, spec.drawDate);
  assert.equal(before.room.exchangeDate, spec.exchangeDate);
  assert.equal(before.room.timezone, spec.timezone);
  const link = (await manage({ type: "recovery", member: before.me.id })).data;
  await Promise.all([manage({ type: "draw" }), manage({ type: "draw" })]);
  const pairs = await Promise.all(participants.map(p => roster(p.cookie)));
  assert.equal(new Set(pairs.map(p => p.room.recipient.id)).size, participants.length);
  for (const board of pairs) {
    assert.notEqual(board.me.id, board.room.recipient.id);
    assert.equal(board.room.drawn, true);
    assert.equal(board.room.revealed, false);
    assert.ok(!("pairs" in board.room));
    assert.ok(!("giver" in board.room));
  }
  await manage({ type: "draw" });
  assert.deepEqual((await roster(pine.cookie)).room.recipient, pairs[1].room.recipient);
  assert.equal((await roomsDb.query("select 1 from game.draw where room=$1", [room])).rows.length, participants.length);
  // A link issued to another member by the host is not authority to see that person's assignment.
  await call(room + "/recover", 409, host.cookie, link);
  const sessionCount = async () => (await roomsDb.query("select 1 from game.sessions where room=$1", [room])).rows.length;
  const priorCount = await sessionCount();
  const pending = await call(room + "/recover", 200, "", link);
  assert.equal(await sessionCount(), priorCount, "an old server cannot treat pending devices as approved");
  assert.match(pending.data.approvalCode, /^\d{8}$/);
  const restricted = await roster(pending.cookie);
  assert.deepEqual(Object.keys(restricted).sort(), ["approvalCode", "me", "pending", "recoveryPending"]);
  assert.deepEqual(restricted.me, { id: before.me.id });
  for (const path of ["me/wishlist", "manage", "threads", "exchange", "class/" + pairs[0].me.id]) {
    await call(room + "/" + path, 401, pending.cookie);
  }
  const confirm = { code: restricted.approvalCode };
  await call(room + "/me/confirm", 401, pending.cookie, confirm);
  await call(room + "/me/recovery", 401, pending.cookie, {});
  await call(room + "/me/confirm", 404, host.cookie, confirm);
  await call(room + "/me/confirm", 404, snow.cookie, confirm);
  await call(room + "/me/confirm", 200, pine.cookie, confirm);
  assert.equal(await sessionCount(), priorCount + 1);
  await call(room + "/me/confirm", 404, pine.cookie, confirm);
  assert.deepEqual((await roster(pending.cookie)).room.recipient, pairs[1].room.recipient);
  await call(room + "/recover", 401, "", link);
  const personal = (await call(room + "/me/recovery", 200, pine.cookie, {})).data;
  await call(room + "/recover", 401, "", { token: pine.data.recovery });
  const again = await call(room + "/recover", 200, "", personal);
  assert.equal(again.data.approvalCode, undefined);
  assert.deepEqual((await roster(again.cookie)).room.recipient, pairs[1].room.recipient);
  await call(room + "/recover", 401, "", personal);
  const staleLink = (await manage({ type: "recovery", member: before.me.id })).data;
  const stale = await call(room + "/recover", 200, "", staleLink);
  await roomsDb.query("update game.pending_access set expires=now()-interval '1 minute' where room=$1", [room]);
  await call(room + "/me/confirm", 404, pine.cookie, { code: stale.data.approvalCode });
  await call(room + "/class", 401, stale.cookie);
  console.log("Passed: date/timezone, idempotent draw, bounded recovery and independent member approval");
}
