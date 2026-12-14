import test from "node:test";
import assert from "node:assert/strict";
import { localIdeas, spendingBand } from "../src/server/gift/ideas.ts";
const blank = {items:[], avoid:"", surprise:false};
const cap = {minor:550000, currency:"KZT"};
test("F01 F19: empty letter still returns distinct deterministic suggestions in all locales", () => {
  for (const lang of ["ru","kk","en"]) {
    const ideas = localIdeas(blank,lang,cap).candidates.slice(0,4);
    assert.deepEqual(ideas,localIdeas(blank,lang,cap).candidates.slice(0,4));
    assert.equal(new Set(ideas.map(x=>x.topic)).size, 4);
    assert.ok(ideas.every(x=>x.source === "general"));
  }
});
test("F01 F05: respect shared preferences, then recent replies and explicit rejections", () => {
  const info = {...blank,items:[{title:"Туризм"}]};
  assert.equal(localIdeas(info,"ru",cap).candidates[0].topic,"hiking");
  const refined = localIdeas(info,"ru",cap,["любит книги, но без кофе"]);
  assert.equal(refined.candidates[0].topic,"books");
  assert.equal(refined.permits("Кофе"), false);
  const next = localIdeas(info,"en",cap,["music"],["pick"]);
  assert.equal(next.candidates[0].id,"sheet");
  assert.equal(next.candidates.some(c=>c.id==="pick"),false);
});
test("F01 F05: multilingual exclusions override preferences and marketplace matches", () => {
  for (const avoid of ["шай","чай","tea"]) {
    const plan = localIdeas({...blank,avoid}, "kk", cap, ["шай, кітап"]);
    assert.ok(plan.candidates.every(g=>g.topic!=="tea"));
    assert.equal(plan.permits("Чашка для чая"),false);
  }
  assert.equal(localIdeas(blank,"kk",cap,["спорт керек емес"]).permits("Футбольный мяч"),false);
  assert.equal(localIdeas(blank,"en",cap,["no gaming, books please"]).candidates[0].topic,"books");
});
test("F01 F19: price tier changes format without inventing prices", () => {
  assert.equal(spendingBand(null), 0);
  assert.equal(spendingBand({minor:2200,currency:"EUR"}),2);
  assert.equal(localIdeas(blank,"en",null,["books"]).candidates[0].id,"ribbon");
  assert.equal(localIdeas(blank,"en",cap,["books"]).candidates[0].id,"sleeve");
  const plan = localIdeas({...blank,items:[{title:"Книга личное имя",note:"private note"}]}, "ru", cap);
  assert.doesNotMatch(JSON.stringify(plan.candidates), /личное|private/);
});
