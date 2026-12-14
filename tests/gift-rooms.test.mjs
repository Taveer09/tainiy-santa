import test from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";
import { PGlite } from "@electric-sql/pglite";
import { PGLiteSocketServer } from "@electric-sql/pglite-socket";
import postgres from "postgres";
import { readFile } from "node:fs/promises";

// Production imports are resolved by Next; Node's type stripper needs explicit extensions.
const hook=registerHooks({resolve(spec,ctx,next){
  if (spec.startsWith(".") && !spec.endsWith(".ts") && ctx.parentURL?.includes("/src/server/"))
    return next(spec+".ts",ctx);
  return next(spec,ctx);
}});
const {handleGift}=await import("../src/server/gift/route.ts");
hook.deregister();

test("F01 F02 F05: an authenticated room actor can only refine their own assignment",async()=>{
  const db=await PGlite.create();
  const listener=new PGLiteSocketServer({db,host:"127.0.0.1",port:0});
  await listener.start();
  const sql=postgres("postgres://postgres@"+listener.getServerConn()+"/postgres",{prepare:false,max:1});
  // The isolated test worker never consults actual API credentials or the network.
  delete process.env.OPENROUTER_API_KEY;
  delete process.env.MARKETPLACE_API_URL;
  delete process.env.MARKETPLACE_API_TOKEN;
  const original=globalThis.fetch;
  const sent=[];
  globalThis.fetch=async url=>{
    sent.push(String(url));
    return Response.json({products:[{
      marketplace:"kaspi", id:"a", title:"Обложка для книги", currency:"KZT", price:4000,
      deliveryCost:1000, productUrl:"https://kaspi.kz/shop/p/fixture", inStock:true, fetchedAt:new Date().toISOString()
    }]});
  };
  try{
    for(const f of ["db/rooms.sql","db/rooms-v2.sql"]) await db.exec(await readFile(f,"utf8"));
    const [room]=await sql`insert into game.rooms (title,budget,code,drawing,drawn_at) values ('Test','5 000 ₸','TST23',true,now()) returning id`;
    const [a,b,c]=await sql`insert into game.members (room,name,status) values
      (${room.id},'fixture-a','approved'), (${room.id},'fixture-b','approved'), (${room.id},'fixture-c','approved') returning id`;
    await sql`insert into game.wishlists (room,participant) values (${room.id},${b.id}), (${room.id},${c.id})`;
    await sql`insert into game.draw(room,giver,recipient) values
      (${room.id},${a.id},${b.id}), (${room.id},${b.id},${c.id}), (${room.id},${c.id},${a.id})`;
    const me={id:a.id,budget:"5 000 ₸",drawing:true,drawn_at:new Date()};
    const call=(body={},action="assistant",overrides={})=>handleGift({roomId:room.id,sql,me,body,request:{method:"POST"},action,...overrides});
    assert.equal((await call({}, "assistant",{me:{...me,drawn_at:null}})).status,409);
    assert.equal((await call({recipientId:c.id})).status,400);
    assert.equal((await call({messages:Array(6).fill("music")})).status,400);
    assert.equal((await call({messages:["x".repeat(241)]})).status,400);
    assert.equal((await call({limit:{currency:"KZT",minor:500001}})).status,400);
    assert.equal((await call({},"budget",{me:{...me,budget:"договоримся"}})).status,422);
    const empty=await call();
    assert.match(empty.headers.get("Cache-Control"),/no-store/);
    const reply=await empty.json();
    assert.equal(reply.provider,"local");
    assert.equal(reply.reason,"unconfigured");
    assert.equal(reply.ideas.length,4);
    assert.equal(reply.limit.minor,500000);
    await sql`update game.wishlists set items='[{"title":"Книга fixture-b"}]'::jsonb,avoid='кофе' where participant=${b.id}`;
    await sql`update game.wishlists set items='[{"title":"football fixture-c"}]'::jsonb where participant=${c.id}`;
    const picks=await (await call({locale:"en"})).json();
    assert.equal(picks.ideas[0].id,"sleeve");
    for(const word of [a.id,b.id,c.id,"fixture","кофе"]) assert.ok(!JSON.stringify(picks).includes(word));
    const refined=await (await call({locale:"kk",messages:["музыка"],rejected:["pick"]})).json();
    assert.equal(refined.ideas[0].id,"sheet");
    assert.equal((await (await call({},"budget")).json()).status,"unavailable");
    assert.equal(sent.length,0);
    process.env.MARKETPLACE_API_URL="https://catalog.invalid";
    const quote=await (await call({messages:["Книги для fixture-user"]},"budget")).json();
    assert.equal(quote.bundles[0].remainingMinor,0);
    assert.equal(quote.bundles[0].totalMinor,500000);
    assert.ok(sent.length>0);
    for(const url of sent) assert.doesNotMatch(decodeURIComponent(url),/fixture|кофе/);
    assert.deepEqual((await (await call({messages:["Без книг"]},"budget")).json()).bundles,[]);
  } finally {
    globalThis.fetch=original;
    delete process.env.MARKETPLACE_API_URL;
    await sql.end();await listener.stop();await db.close();
  }
});
