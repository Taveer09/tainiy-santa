import { test } from "node:test";
import assert from "node:assert/strict";
import { roomBudget, resolveBudget, buildBundles } from "../src/server/gift/budget.ts";

const money = {minor: 500000, currency: "KZT"};
const offer = (key, priceMinor, deliveryMinor = 0, other = {}) => ({
  key, title: key, priceMinor, deliveryMinor, currency: "KZT", url: "https://store.invalid/"+key,
  marketplace: "test", relevance: 1, comparisonKey: null, ...other,
});

test("F02 reads only explicit amounts, including grouped legacy room labels", () => {
  for (const s of ["5 000 ₸", "до 5\u00a0000 тг.", "5000 тенге", "5000 ТЕҢГЕ", "KZT 5000"]) assert.deepEqual(roomBudget(s), money);
  assert.deepEqual(roomBudget("$ 19.95"), {minor:1995, currency:"USD"});
  assert.deepEqual(roomBudget("35,1 €"), {minor:3510, currency:"EUR"});
  for (const s of ["", "по желанию", "3-5 тыс.", "5,000 ₸", "0 ₸", "1 000", "USD 2 EUR", "-500 ₸"]) assert.equal(roomBudget(s), null);
});
test("F02 group ceiling cannot be enlarged or relabelled", () => {
  assert.equal(resolveBudget(money, {...money, minor:500001}), null);
  assert.equal(resolveBudget(money, {...money, currency:"EUR"}), null);
  assert.deepEqual(resolveBudget(null, money), money);
  assert.equal(resolveBudget(money, {...money, minor:110011}).minor, 110011);
});
test("F02 sums 1–3 items in minor units, including known fees", () => {
  const quote = [offer("a", 100001),offer("b", 99999, 10000),offer("c", 290000)];
  const bundles = buildBundles(quote, money);
  assert.deepEqual(bundles.map(b => b.items.length), [1,2,3]);
  assert.deepEqual(bundles.map(b => b.remainingMinor), [399999,290000,0]);
  assert.equal(bundles[2].unknownDelivery, false);
  assert.equal(buildBundles(quote, {...money, minor:499999}).length, 2);
});
test("F02 flags unknown postage and rejects invalid price, currency or delivery", () => {
  const result = buildBundles([offer("x", 88, null), offer("y", 12, -1), offer("z", 0), offer("b", NaN),
    offer("wrong", 1, 0, {currency:"EUR"}), offer("float", 3.01), offer("huge", 1, Infinity)], money);
  assert.equal(result.length, 1);
  assert.equal(result[0].unknownDelivery, true);
  assert.equal(result[0].totalMinor, 88);
});
test("F02 never bundles duplicate URLs, variant keys, or titles", () => {
  const a = offer("a", 200, 0, {comparisonKey:"sku"});
  for (const attrs of [{title:"A"}, {url:a.url+"?src=other"}, {comparisonKey:"sku"}, {key:"a"}])
    assert.equal(buildBundles([a,offer("b", 200, 0, attrs)], money).length, 1);
});
test("F02 one-item swap preserves the other products and rejects stale sets", () => {
  const products = ["a","b","c","d"].map(k => offer(k, 1234));
  const result = buildBundles(products, money, {keep:["a","b"], remove:"c"});
  assert.deepEqual(result[0].items.map(i=>i.key), ["a","b","d"]);
  for (const keep of [["a","missing"],["a","a"],["c"],["a","b","d"]])
    assert.deepEqual(buildBundles(products, money, {keep, remove:"c"}), []);
  assert.deepEqual(buildBundles(products, money, {keep:["a"], remove:"stale"}), []);
});
