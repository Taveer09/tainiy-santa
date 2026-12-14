import test from "node:test";
import { createHash } from "node:crypto";
import assert from "node:assert/strict";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres from "postgres";
import { readFile } from "node:fs/promises";
import { reserve } from "../src/server/gift/quota.ts";

test("F18 concurrent reservations, quotas, UTC rollover, failure and recovery across SQL clients", async () => {
  const db=await PGlite.create();
  const server=new PGLiteSocketServer({db,host:"127.0.0.1",port:0,maxConnections:2});
  await server.start();
  const connect=()=>postgres("postgres://postgres@"+server.getServerConn()+"/postgres",{max:1,prepare:false,onnotice:()=>{}});
  const a=connect(), b=connect();
  try {
    for (const file of ["db/rooms.sql","db/rooms-v2.sql"]) await db.exec(await readFile(file,"utf8"));
    const pending=await Promise.all([reserve(a,"one","m"),reserve(b,"one","m")]);
    const first=pending.find(r=>r.ok);
    assert.ok(first, JSON.stringify(pending));
    assert.equal(pending.filter(r=>r.reason==="busy").length,1,JSON.stringify(pending));
    await a`update game.ai_leases set expires=now()-interval '2 seconds'`;
    const fresh=await reserve(b,"one","m");
    assert.ok(fresh.ok);
    await first.done();
    assert.equal((await reserve(a,"one","m")).reason,"busy");
    await fresh.done();
    for(let n=0;n<6;n++){
      const gate=await reserve(b,"one","m");
      assert.ok(gate.ok); await gate.done();
    }
    assert.equal((await reserve(a,"one","m")).reason,"quota");
    const [total]=await a`select sum(hits)::int as hits from game.rate_limits`;
    assert.equal(total.hits,32); // No partially committed quota reservations.
    // Seed the cap explicitly to avoid depending on a minute boundary in CI.
    const hash = scope=>createHash("sha256").update("gift-v2:"+scope).digest("hex");
    await a`update game.rate_limits set hits=12,expires=now()+interval '30 seconds' where key=${hash("global:minute")}`;
    assert.equal((await reserve(a,"other","other")).reason,"quota");
    await a`update game.rate_limits set hits=0 where key=${hash("global:minute")}`;
    await a`update game.rate_limits set hits=40,expires=now()+interval '2 hours' where key=${hash("global:day")}`;
    assert.equal((await reserve(a,"other","other")).reason,"quota");
    await a`update game.rate_limits set expires=now()-interval '1 minute'`;
    const reset=await reserve(a,"one","m"); assert.ok(reset.ok); await reset.done();
    await a`drop table game.ai_leases`;
    assert.equal((await reserve(b,"one","m")).reason,"offline");
  } finally {
    await Promise.all([a.end(),b.end()]); await server.stop(); await db.close();
  }
});
