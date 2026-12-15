import test from "node:test";
import assert from "node:assert/strict";
import { makeRoomDraw } from "../src/server/v2/draw.ts";

for (const size of [2, 3, 4, 7, 50, 200, 1000]) {
  test("draw: one complete non-self cycle for " + size, () => {
    const members = Object.freeze(Array.from({ length: size }, (_, i) => "member-" + i));
    for (let i = 0; i < 10; i++) {
      const pairs = makeRoomDraw("room", members);
      assert.equal(pairs.length, size);
      const next = new Map(pairs.map(({ room, giver, recipient }) => {
        assert.equal(room, "room");
        assert.notEqual(giver, recipient);
        return [giver, recipient];
      }));
      const visited = new Set();
      let cursor = members[0];
      for (let j = 0; j < size; j++) {
        assert.ok(!visited.has(cursor));
        visited.add(cursor);
        cursor = next.get(cursor);
      }
      assert.equal(cursor, members[0]);
      assert.deepEqual(visited, new Set(members));
    }
  });
}
test("draw: no empty or duplicate rosters", () => {
  for (const bad of [[], ["a"], ["a", "b", "a"]]) assert.throws(() => makeRoomDraw("r", bad), RangeError);
});
