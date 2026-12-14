import test from "node:test";
import assert from "node:assert/strict";
import { suggest } from "../src/server/gift/provider.ts";
import { localIdeas } from "../src/server/gift/ideas.ts";
const candidates = localIdeas({items:[{title:"private music"}],avoid:"tea",surprise:false},"en",null,["books in our city"]).candidates;
const input = {candidates,band:0,currency:"KZT",region:"KZ",turn:0};
const response = answer => Response.json({choices:[{message:{content:JSON.stringify(answer)}}]});
const good = {choices:[candidates[1].id,candidates[0].id], ask:"avoid"};
const key = "test-fixture-not-a-key";
const grant = () => Promise.resolve({ok:true,done:async()=>{}});
test("F01 F05 only approved ids and categories leave server; no personal text, options or prices", async () => {
  let envelope, uri;
  const out = await suggest(input,{key,reserve:grant,request:async(url,init)=>{
    uri=url; envelope=JSON.parse(init.body); return response(good);
  }});
  assert.equal(uri,"https://openrouter.ai/api/v1/chat/completions");
  assert.equal(envelope.model,"openrouter/free");
  assert.deepEqual(envelope.provider.max_price,{prompt:0,completion:0,request:0});
  assert.doesNotMatch(JSON.stringify(envelope.messages),/private|our city|test-fixture|tea|Закладка|sender|recipient|title/);
  assert.equal(out.ideas[0].id,good.choices[0]);
  assert.equal(out.provider,"openrouter");
  assert.equal(out.question,"avoid");
  assert.ok(out.ideas.every(i=>Object.keys(i).length===3));
});
test("F18 F19 no outbound attempt if key absent, leased, quota exhausted, database unavailable or catalogue empty",async () => {
  let called = 0;
  const request = async()=>{called++;return response(good)};
  for (const reason of ["busy","quota","offline"]) {
    const r=await suggest(input,{key,request,reserve:async()=>({ok:false,reason})});
    assert.equal(r.reason,reason); assert.equal(r.provider,"local");
  }
  assert.equal((await suggest(input,{request,reserve:grant})).reason,"unconfigured");
  assert.equal((await suggest({...input,candidates:[]},{key,request,reserve:grant})).reason,"no_match");
  assert.equal((await suggest(input,{key,request,reserve:async()=>{throw Error("No DB")}})).reason,"offline");
  assert.equal(called,0);
});
test("F19 malformed, unknown, repeated, oversized and failed replies all release the lease; no second provider", async()=>{
  const failures = [
    ()=>response({...good,choices:["xyz"]}),()=>response({...good,choices:["days","days"]}),
    ()=>response({...good,url:"not permitted"}),()=>response({...good,ask:"other"}),
    ()=>Response.json({}),()=>new Response("a".repeat(20000)),()=>new Response(null,{status:429}),
    ()=>new Response(null,{status:503}),()=>{throw Error("network")}
  ];
  let released=0, calls=0;
  for(const failure of failures){
    const r=await suggest(input,{key,reserve:async()=>({ok:true,done:async()=>{released++}}),request:async()=>{calls++;return failure()}});
    assert.equal(r.provider,"local"); assert.equal(r.ideas[0].id,candidates[0].id);
  }
  assert.equal(released, failures.length); assert.equal(calls, failures.length);
});
