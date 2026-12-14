import assert from "node:assert/strict";
import { test } from "node:test";
import { STORY_HEIGHT, STORY_WIDTH, storyCardText, paintStoryCard } from "../src/product/story-card.ts";

const input = { groupName: "Друзья \u202e ✨", revealedAt: "2026-12-25T08:00:00Z", timezone: "Asia/Almaty", guess: "right",
  me: { displayName: "Саша", id: "private-me-id" }, santa: { displayName: "Айша", avatar: { url: "https://invalid.local/avatar" } },
  personId: "other-id", selectedGuess: "someone", privateThread: "do not render",
};

test("the canvas only receives localized print text and the allowed reveal names", () => {
  for (const language of ["ru", "kk", "en"]) {
    const p = storyCardText(input, language);
    assert.equal(p.from, "Айша");
    assert.equal(p.group, "Друзья ✨");
    assert.ok(new Set([p.brand, p.result, p.greeting, p.label]).size === 4);
    assert.ok(p.to.endsWith("Саша"));
    for (const secret of ["private-me-id", "other-id", "avatar", "invalid.local", "do not render", "someone"]) {
      assert.ok(!JSON.stringify(p).includes(secret));
    }
  }
  assert.notEqual(storyCardText(input, "en").result, storyCardText({ ...input, guess: "wrong" }, "en").result);
});

test("the canvas combines the established aspect ratio and bounded text", () => {
  const fills = [];
  const commands = [];
  const ctx = {
    measureText: text => ({ width: text.length * 60 }),
    fillRect: (...args) => commands.push(args),
    strokeRect() {}, setLineDash() {}, beginPath() {}, moveTo() {}, lineTo() {}, stroke() {}, arc() {}, fill() {},
    fillText: (...args) => fills.push(args),
  };
  const strings = storyCardText({ ...input, groupName: "👋".repeat(150) }, "kk");
  assert.equal(Array.from(strings.group).length, 70);
  paintStoryCard(ctx, strings, { display: "monospace", mono: "monospace", hand: "cursive", shell: "#000",
    paper: "#fff", ink: "#000", wax: "#691b17", accent: "#ffae00" });
  assert.deepEqual(commands[0], [0, 0, STORY_WIDTH, STORY_HEIGHT]);
  assert.deepEqual([STORY_WIDTH, STORY_HEIGHT], [1080, 1920]);
  assert.ok(fills.some(([word]) => word === "Айша"));
});
