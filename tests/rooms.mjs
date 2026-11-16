import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";

export async function roomsSmoke(origin, legacyCookie) {
  const session = response => ({
    cookie: response.headers.get("set-cookie").split(";")[0],
    path: response.headers.get("set-cookie"),
  });
  async function call(path, status, { method = "GET", cookie = "", body } = {}) {
    const response = await fetch(origin + "/api/rooms/" + path, {
      method, headers: { origin, cookie, "content-type": "application/json", "idempotency-key": randomUUID() },
      body: body === undefined ? undefined : JSON.stringify(body),
    });
    const data = response.status === 204 ? null : await response.json();
    assert.equal(response.status, status, method + " " + path + ": " + JSON.stringify(data));
    return { response, data };
  }
  async function create(title, drawing) {
    const { response, data } = await call("create", 200, { method: "POST", body: {
      title, name: "Хозяин", exchangeDate: "2026-12-25", budget: "5000 ₸", drawing,
    } });
    const { cookie, path } = session(response);
    assert.match(path, new RegExp("Path=/api/rooms/" + data.room));
    const { data: manager } = await call(data.room + "/manage", 200, { cookie });
    return { id: data.room, cookie, manager, recovery: data.recovery };
  }
  const first = await create("Первая комната", true);
  const second = await create("Вторая комната", false);
  const host = first.manager.members[0];
  const anotherHost = second.manager.members[0];
  const command = (body, status = 200) => call(first.id + "/manage", status, { method: "POST", cookie: first.cookie, body });
  const board = (cookie, status = 200) => call(first.id + "/class", status, { cookie });
  await board(legacyCookie, 401);
  await board(second.cookie, 401);
  await call(second.id + "/class", 401, { cookie: first.cookie });
  await call(first.id + "/class/" + anotherHost.id, 404, { cookie: first.cookie });

  const { response: joined } = await call("join", 200, { method: "POST", body: { name: "Мила", code: first.manager.code } });
  const { cookie: mila } = session(joined);
  assert.deepEqual((await board(mila)).data, { pending: true, title: "Первая комната" });
  await call(first.id + "/me/wishlist", 403, { cookie: mila });
  await command({ type: "draw" }, 409);
  const { data: pending } = await call(first.id + "/manage", 200, { cookie: first.cookie });
  const member = pending.members.find(person => person.status === "pending");
  await command({ type: "approval", member: anotherHost.id, approve: true }, 404);
  await command({ type: "approval", member: member.id, approve: true });
  await call(first.id + "/manage", 404, { cookie: mila });
  assert.equal((await board(mila)).data.members.length, 2);

  const list = { items: [{ id: randomUUID(), title: "Чай", url: "" }], avoid: "", surprise: false, version: 0 };
  await call(first.id + "/me/wishlist", 200, { method: "PUT", cookie: mila, body: list });
  await call(first.id + "/me/wishlist", 409, { method: "PUT", cookie: mila, body: list });
  const { data: profile } = await call(first.id + "/class/" + member.id, 200, { cookie: first.cookie });
  assert.equal(profile.items[0].title, "Чай");

  const postThread = recipientId => call(first.id + "/threads", recipientId === host.id ? 201 : 404, {
    method: "POST", cookie: mila, body: { recipientId, body: "Какой подарок?" },
  });
  await postThread(anotherHost.id);
  const { data: thread } = await postThread(host.id);
  const { data: inbox } = await call(first.id + "/threads/" + thread.id, 200, { cookie: first.cookie });
  assert.equal(inbox.thread.name, "Анонимный Санта");
  assert.ok(!JSON.stringify(inbox).includes(member.id));
  await call(second.id + "/threads/" + thread.id, 404, { cookie: second.cookie });
  await call(first.id + "/threads/" + thread.id + "/messages", 200, {
    method: "POST", cookie: first.cookie, body: { body: "Подойдёт чай" },
  });
  const { data: answered } = await call(first.id + "/threads/" + thread.id, 200, { cookie: mila });
  assert.equal(answered.messages.at(-1).body, "Подойдёт чай");

  await command({ type: "draw" });
  await command({ type: "draw" });
  assert.equal((await board(mila)).data.room.recipient.id, host.id);
  assert.equal((await board(first.cookie)).data.room.recipient.id, member.id);
  await call("join", 409, { method: "POST", body: { name: "Поздний гость", code: first.manager.code } });
  await command({ type: "joining", open: true }, 409);

  const { data: recovery } = await command({ type: "recovery", member: member.id });
  await call(second.id + "/recover", 401, { method: "POST", body: { token: recovery.token } });
  const { response: recovered } = await call(first.id + "/recover", 200, { method: "POST", body: { token: recovery.token } });
  assert.equal((await board(session(recovered).cookie)).data.me.id, member.id);
  await call(first.id + "/recover", 401, { method: "POST", body: { token: recovery.token } });
  const { response: hostRecovery } = await call(first.id + "/recover", 200, { method: "POST", body: { token: first.recovery } });
  assert.equal((await board(session(hostRecovery).cookie)).data.room.host, true);
  await command({ type: "close" });
  await board(mila, 410);
  assert.equal((await fetch(origin + "/api/class", { headers: { cookie: legacyCookie } })).status, 200);
  assert.equal((await fetch(origin + "/api/class", { headers: { cookie: second.cookie } })).status, 401);
  console.log("Passed: room isolation, approval, wishlists, anonymous mail, draw, recovery, close, 9H compatibility");
}
