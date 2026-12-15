import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { setTimeout } from "node:timers/promises";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import { generateVAPIDKeys } from "web-push";

const db = await PGlite.create();
const socket = new PGLiteSocketServer({ db, host: "127.0.0.1", port: 0, maxConnections: 8 });
await socket.start();
const address = socket.getServerConn();
const roomsDb = await PGlite.create();
const roomsSocket = new PGLiteSocketServer({ db: roomsDb, host: "127.0.0.1", port: 0, maxConnections: 8 });
await roomsSocket.start();
const port = process.env.SANTA_TEST_PORT || "3387";
const origin = "http://127.0.0.1:" + port;
const pushKeys = generateVAPIDKeys();
const child = spawn(process.execPath, ["node_modules/next/dist/bin/next", "dev", "-H", "127.0.0.1", "-p", port], {
  env: { ...process.env, DATABASE_URL: `postgres://postgres@${address}/postgres`, ROOMS_DATABASE_URL: `postgres://postgres@${roomsSocket.getServerConn()}/postgres`, SITE_ORIGIN: origin,
    ADMIN_DATABASE_URL: "", MARKETPLACE_API_URL: "", MARKETPLACE_API_TOKEN: "", OPENROUTER_API_KEY: "",
    VAPID_PUBLIC_KEY: pushKeys.publicKey, VAPID_PRIVATE_KEY: pushKeys.privateKey },
  stdio: "inherit",
});

function request(path, method = "GET", cookie = "", data, key = randomUUID()) {
  return fetch(origin + "/api/" + path, {
    method, headers: { origin, cookie, "content-type": "application/json", "idempotency-key": key },
    body: data === undefined ? undefined : JSON.stringify(data),
  });
}

try {
  await db.exec(await readFile("db/schema.sql", "utf8"));
  await roomsDb.exec(await readFile("db/rooms.sql", "utf8"));
  await roomsDb.exec(await readFile("db/rooms-v2.sql", "utf8"));
  const ids = Array.from({ length: 3 }, randomUUID);
  const tokens = ["a".repeat(43), "b".repeat(43), "c".repeat(43)];
  for (const [index, id] of ids.entries()) {
    await db.query("insert into santa.participants (id,name) values ($1,$2)", [id, ["Аня", "Борис", "Саша"][index]]);
    await db.query("insert into santa.wishlists (participant) values ($1)", [id]);
    await db.query("insert into santa.invites (hash,participant,expires) values ($1,$2,now()-interval '1 hour')",
      [createHash("sha256").update(tokens[index]).digest("hex"), id]);
  }
  let guest;
  for (let attempt = 0; attempt < 60 && !guest; attempt++) {
    guest = await request("class").catch(() => undefined);
    if (!guest) await setTimeout(250);
  }
  assert.equal(guest?.status, 401);
  const attempts = await Promise.all([request("session", "POST", "", { token: tokens[0] }), request("session", "POST", "", { token: tokens[0] })]);
  assert.deepEqual(attempts.map(response => response.status).sort(), [204, 204]);
  const cookie = response => {
    assert.equal(response.status, 204);
    return response.headers.get("set-cookie").split(";")[0];
  };
  const anna = cookie(attempts.find(response => response.status === 204));
  assert.equal((await request("class", "GET", cookie(attempts[1]))).status, 200);
  await db.query("update santa.invites set revoked=now() where participant=$1", [ids[0]]);
  assert.equal((await request("session", "POST", "", { token: tokens[0] })).status, 401);
  const boris = cookie(await request("session", "POST", "", { token: tokens[1] }));
  const sasha = cookie(await request("session", "POST", "", { token: tokens[2] }));
  const endpoint = "https://fcm.googleapis.com/fcm/send/test-fixture";
  const settings = (type, session) => request("push", "POST", session, { type, endpoint }).then(response => response.json());
  assert.equal((await request("push")).status, 401);
  assert.deepEqual(await (await request("push", "GET", anna)).json(), { publicKey: pushKeys.publicKey });
  assert.equal((await request("push", "POST", anna, { type: "enable", endpoint: "https://localhost/push" })).status, 400);
  assert.deepEqual(await (await request("push", "POST", anna, { type: "enable", endpoint, keys: { p256dh: pushKeys.publicKey, auth: "A".repeat(22) } })).json(), { enabled: true });
  assert.deepEqual(await settings("status", boris), { enabled: false });
  await settings("disable", boris);
  assert.deepEqual(await settings("status", anna), { enabled: true });
  await settings("disable", anna);
  assert.deepEqual(await settings("status", anna), { enabled: false });
  await db.query("insert into santa.participants (id,name) values ($1,'Проверка входа')", ["c7711bae-c2c3-46aa-9333-0f9da6cfac93"]);
  const roster = await (await request("class", "GET", anna)).json();
  assert.equal(roster.members.length, 3);
  const list = { items: [{ id: randomUUID(), title: "Чай", url: "" }], avoid: "", surprise: false, version: 0 };
  assert.equal((await request("me/wishlist", "PUT", anna, list)).status, 200);
  assert.equal((await request("me/wishlist", "PUT", anna, list)).status, 409);
  assert.equal((await (await request("class/" + ids[0], "GET", boris)).json()).items[0].title, "Чай");
  const key = randomUUID();
  const question = { recipientId: ids[0], body: "Какой чай?" };
  const first = await request("threads", "POST", boris, question, key);
  assert.equal(first.status, 201);
  const { id } = await first.json();
  assert.equal((await (await request("threads", "POST", boris, question, key)).json()).id, id);
  assert.equal((await request("threads/" + id, "GET", sasha)).status, 404);
  assert.equal((await request("threads/" + id + "/messages", "POST", sasha, { body: "Привет" })).status, 404);
  const raw = await (await request("threads/" + id, "GET", anna)).text();
  assert.ok(!raw.includes(ids[1]) && !raw.includes("Борис"));
  assert.equal(JSON.parse(raw).thread.name, "Анонимный Санта");
  assert.equal((await request("threads/" + id + "/messages", "POST", anna, { body: "Зелёный" })).status, 200);
  assert.deepEqual((await (await request("threads/" + id, "GET", boris)).json()).messages.map(message => message.body), ["Какой чай?", "Зелёный"]);
  if (process.argv.includes("--browser")) {
    // Build dynamic pages once before mounting several isolated browser clients.
    await fetch(origin + "/rooms/00000000-0000-4000-a000-000000000001").then(res => res.arrayBuffer());
    const browserTokens = ["d".repeat(43), "e".repeat(43)];
    for (const [index, token] of browserTokens.entries()) {
      await db.query("insert into santa.invites (hash,participant,expires) values ($1,$2,now()+interval '1 hour')",
        [createHash("sha256").update(token).digest("hex"), ids[index]]);
    }
    await db.exec("delete from santa.threads");
    const { browserSmoke } = await import("./browser.mjs");
    await browserSmoke(origin, browserTokens);
    console.log("Passed: Chromium mobile and desktop browser flow");
  }
  const { roomsSmoke } = await import("./rooms.mjs");
  await roomsSmoke(origin, anna, roomsDb);
  // Reapplying the additive migration must preserve existing drawn rooms and sessions.
  await roomsDb.exec(await readFile("db/rooms-v2.sql", "utf8"));
  const { coreSmoke } = await import("./v2-core.mjs");
  await coreSmoke(origin, roomsDb);
  const { exchangeSmoke } = await import("./exchange.mjs");
  await exchangeSmoke(origin, roomsDb);
  const { qaSmoke } = await import("./v2-qa.mjs");
  await qaSmoke(origin, {
    prepareIndependentFixture: async () => {
      // Each scenario represents a separate group of testers. Reset only the
      // synthetic localhost creation counter in this in-memory database.
      const key = createHash("sha256").update("create:local").digest("hex");
      await roomsDb.query("delete from game.rate_limits where key=$1", [key]);
    },
  });
  assert.equal((await (await request("class", "GET", anna)).json()).canPreviewHorror, false);
  assert.equal((await request("rooms-overview")).status, 401);
  assert.equal((await request("rooms-overview", "GET", anna)).status, 404);
  for (const [id, name] of [
    ["5b1479f7-16fd-40d9-9c73-20bf8e53d787", "Али"],
    ["97edbc46-7a15-4036-819b-3f37a1c5ae65", "Тамерлан"],
  ]) {
    const session = randomUUID();
    await db.query("insert into santa.participants (id,name) values ($1,$2)", [id, name]);
    await db.query("insert into santa.sessions (hash,participant,expires) values ($1,$2,now()+interval '1 hour')",
      [createHash("sha256").update(session).digest("hex"), id]);
    const response = await request("class", "GET", "santa_session=" + session);
    assert.equal(response.status, 200);
    const roster = await response.json();
    assert.equal(roster.canPreviewHorror, true);
    assert.equal(roster.canViewRooms, true);
    const overview = await request("rooms-overview", "GET", "santa_session=" + session);
    assert.equal(overview.status, 200);
    const rooms = await overview.json();
    assert.ok(rooms.some(room => room.closed));
    assert.ok(rooms.every(room => !("code" in room) && room.participantNames.length === room.participants));
    assert.ok(rooms.some(room => room.participantNames.includes("Мила")));
  }
  await db.exec("update santa.event set closed_at=now()");
  assert.equal((await request("class", "GET", anna)).status, 401);
  console.log("Passed: invite race, guest access, wishlist/version, anonymous thread, reply, retry, shutdown");
} finally {
  child.kill("SIGTERM");
  await socket.stop();
  await db.close();
  await roomsSocket.stop();
  await roomsDb.close();
}
