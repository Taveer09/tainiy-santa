import assert from "node:assert/strict";
import { test } from "node:test";
import { roomCode } from "../src/app/rooms/lobby-input.ts";
import { LOBBY_COPY } from "../src/app/rooms/lobby-copy.ts";
import { groupInviteUrl } from "../src/product/invites.ts";

test("the lobby accepts short and legacy group codes without truncating long or private inputs", () => {
  for (const code of ["K7M4X", "A098765432"]) {
    const invite = new URL(groupInviteUrl("https://example.com", code));
    assert.equal(roomCode(invite.searchParams.get("code")), code);
    assert.equal(roomCode(" " + code.toLowerCase() + " "), code);
  }
  for (const bad of ["", "K7M4", "I012O", "K7M4Х", "K7M4X8", "A0987654320", "A098765432#token=test"]) {
    assert.equal(roomCode(bad), "");
  }
});

test("all three languages label every wizard step, missing dates and in-person limitations", () => {
  for (const language of ["ru", "kk", "en"]) {
    const copy = LOBBY_COPY[language];
    assert.deepEqual(Object.keys(copy), Object.keys(LOBBY_COPY.ru));
    assert.equal(new Set(copy.steps).size, 3);
    assert.notEqual(copy.next, copy.skip);
    for (const field of ["reveal", "offline"]) assert.match(copy[field], /Grand Reveal/);
  }
});
