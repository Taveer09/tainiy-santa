import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import sharp from "sharp";

/** Use only the local integration runner's disposable PGlite database. */
export async function exchangeSmoke(origin, roomsDb) {
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const send = async (path, cookie, method = "GET", body, key = randomUUID()) => {
    const response = await fetch(origin + "/api/rooms/" + path, {
      headers: { origin, cookie, "content-type": "application/json", "idempotency-key": key },
      method, body: body === undefined ? undefined : JSON.stringify(body),
    });
    assert.match(response.headers.get("cache-control") ?? "", /no-store/);
    return response;
  };
  const call = async (path, cookie, status = 200, method, body, key) => {
    const response = await send(path, cookie, method, body, key);
    assert.equal(response.status, status, method + " " + path + " returned " + response.status);
    return response.json();
  };
  const cookieOf = response => response.headers.get("set-cookie").split(";")[0];
  const created = await send("create", "", "POST", {
    title: "Пять конвертов", name: "Организатор", exchangeDate: "2099-12-25", budget: "5000 ₸", drawing: true,
  });
  assert.equal(created.status, 200);
  const { room } = await created.json();
  const host = cookieOf(created);
  const exchange = room + "/exchange";
  const { code } = await call(room + "/manage", host);
  const cookies = [host];
  for (const name of ["Лиса", "Заяц", "Ёж", "Корги"]) {
    const joined = await send("join", "", "POST", { code, name });
    assert.equal(joined.status, 200);
    cookies.push(cookieOf(joined));
  }
  await call(exchange, host, 404);
  await call(room + "/manage", host, 200, "POST", { type: "draw" });
  const players = await Promise.all(cookies.map(async cookie => ({ cookie, ...await call(room + "/class", cookie) })));
  const giver = players.find(p => p.cookie !== host && p.room.recipient.id !== players[0].me.id);
  const receiver = players.find(p => p.me.id === giver.room.recipient.id);
  const g = giver.cookie, r = receiver.cookie;
  await call(exchange, "", 401);
  const before = await call(exchange, r);
  assert.deepEqual(Object.keys(before).sort(), ["guessedId", "ready", "recipient", "santa", "timezone"]);
  assert.equal(before.ready, false);
  assert.equal(before.santa.status, "pending");
  assert.equal(JSON.stringify(before).includes(giver.me.id), false);
  assert.deepEqual((await call(exchange, host)).totals, { total: 5, bought: 0, shipped: 0, received: 0 });
  await call(exchange + "/guess", r, 400, "PUT", { guessedId: receiver.me.id });
  await call(exchange + "/guess", r, 400, "PUT", { guessedId: randomUUID() });
  await call(exchange + "/guess", r, 200, "PUT", { guessedId: giver.me.id });
  const afterGuess = await call(exchange, r);
  assert.deepEqual(afterGuess, { ...before, guessedId: giver.me.id });
  assert.equal((await call(exchange, host)).guessedId, null);
  await call(exchange + "/reveal", g, 404, "POST", {});
  await call(exchange + "/reveal", host, 400, "POST", { force: true });
  await call(exchange + "/reveal", host, 409, "POST", {});

  const out = exchange + "/chat/recipient", inbound = exchange + "/chat/santa";
  const body = { body: "Любишь горький шоколад?" }, nonce = randomUUID();
  await call(out, g, 400, "POST", { ...body, author: receiver.me.id });
  assert.deepEqual((await Promise.all([send(out, g, "POST", body, nonce), send(out, g, "POST", body, nonce)]))
    .map(resp => resp.status).sort(), [200,201]);
  await call(out, g, 409, "POST", { body: "Другое письмо" }, nonce);
  assert.deepEqual((await call(inbound, r)).messages, [{ mine: false, ...body }]);
  await call(inbound, r, 201, "POST", { body: "Да!" }, nonce);
  assert.deepEqual((await call(out, g)).messages, [{ mine: true, ...body }, { mine: false, body: "Да!" }]);
  for (const path of [out, inbound]) assert.deepEqual((await call(path, host)).messages, []);
  assert.deepEqual(await call(room + "/threads", g), []);
  const thread = await roomsDb.query("select id from game.threads where room=$1 and is_exchange", [room]);
  assert.equal(thread.rows.length, 1);
  await call(room + "/threads/" + thread.rows[0].id, g, 404);
  await call(room + "/threads/" + thread.rows[0].id, host, 404);
  for (let i = 1; i < 15; i++) await call(out, g, 201, "POST", { body: String(i) });
  await call(out, g, 429, "POST", body);
  await call(out, g, 200, "POST", body, nonce);

  const stage = (cookie, status, code = 200) => call(exchange + "/status", cookie, code, "PUT", { status });
  await stage(g, "shipped", 409);
  await stage(g, "bought");
  await stage(g, "bought");
  assert.equal((await call(exchange, r)).santa.status, "bought");
  await stage(g, "shipped");
  assert.equal((await call(exchange, r)).santa.status, "shipped");
  const thanks = exchange + "/thanks";
  await call(thanks, r, 409, "PUT", { text: "Спасибо!" });
  await stage(r, "received");
  assert.equal((await call(exchange, g)).recipient.status, "received");
  await call(thanks, r, 400, "PUT", { text: " ", photo: null });
  await call(thanks, r, 400, "PUT", { text: "Спасибо", photo: "data:image/jpeg;base64,/9j/2Q==" });
  await call(thanks, r, 400, "PUT", { text: "Спасибо", photo: "data:image/png;base64,YQ==" });
  const input = await sharp({ create: { width: 64, height: 24, channels: 3, background: "#f2c14e" } })
    .withMetadata().jpeg().toBuffer();
  await call(thanks, r, 200, "PUT", { text: "Спасибо!", photo: "data:image/jpeg;base64," + input.toString("base64") });
  assert.deepEqual((await call(exchange, g)).recipient, { status: "received", thanks: "Спасибо!", hasPhoto: true });
  for (const [viewer, side] of [[g, "recipient"], [r, "santa"]]) {
    const response = await send(exchange + "/photo/" + side, viewer);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("content-type"), "image/jpeg");
    const decoded = await sharp(Buffer.from(await response.arrayBuffer())).metadata();
    assert.equal(decoded.exif, undefined);
    assert.equal(decoded.width, 64);
  }
  for (const side of ["santa", "recipient"]) await call(exchange + "/photo/" + side, host, 404);
  for (const cookie of cookies) await stage(cookie, "received");
  assert.deepEqual((await call(exchange, host)).totals, { total: 5, bought: 1, shipped: 1, received: 5 });
  await call(exchange + "/reveal", host, 409, "POST", {});
  assert.equal((await call(exchange, r)).reveal, undefined);

  // Move the synthetic room between dates, never the public server clock.
  await roomsDb.query("update game.rooms set exchange_date=null where id=$1", [room]);
  await call(exchange + "/reveal", host, 409, "POST", {});
  await roomsDb.query("update game.rooms set exchange_date=(now() at time zone timezone)::date where id=$1", [room]);
  assert.equal((await call(exchange, host)).ready, true);
  assert.equal((await call(exchange, r)).reveal, undefined);
  await call(exchange + "/reveal", host, 200, "POST", {});
  const revealed = (await call(exchange, r)).reveal;
  assert.equal(revealed.chain.length, 5);
  assert.equal(revealed.chain.every((edge, i) => edge.to === revealed.chain[(i + 1) % 5].from), true);
  assert.equal(revealed.story.guess, "right");
  assert.equal(revealed.story.santa.displayName, giver.me.name);
  assert.equal((await call(exchange, host)).reveal.story.guess, "none");
  assert.equal(JSON.stringify(revealed).includes(giver.me.id), false);
  assert.equal(JSON.stringify(revealed).includes("Спасибо!"), false);
  await call(exchange + "/reveal", host, 200, "POST", {});
  assert.deepEqual((await call(exchange, r)).reveal, revealed);
  await call(exchange + "/guess", r, 409, "PUT", { guessedId: players[0].me.id });
  await call(thanks, r, 200, "PUT", { text: "Спасибо!", photo: null });
  await call(exchange + "/photo/recipient", g, 404);
  console.log("Passed: room exchange, private status, pair-only chat, replay, photos, guesses, day gate, reveal and story");
}
