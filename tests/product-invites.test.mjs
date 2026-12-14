import assert from "node:assert/strict";
import { test } from "node:test";
import { groupInviteUrl, isGroupInviteUrl } from "../src/product/invites.ts";

const origin = "https://example.com";

test("the QR and copy use a canonical generic URL for current and old room codes", () => {
  for (const code of ["K7M4X", "A098765432"]) {
    const url = origin + "/rooms?code=" + code;
    assert.equal(groupInviteUrl(origin, code), url);
    assert.ok(isGroupInviteUrl(url, origin));
  }
});

test("personal recovery, other origin, noncanonical links and invalid code are never QR targets", () => {
  for (const value of [
    origin + "/rooms/00000000-ffff-4444-8888-000000000000#token=example",
    origin + "/rooms?code=K7M4X#token=example",
    origin + "/rooms?code=K7M4X&token=example",
    origin + "/rooms?code=K7M4X&code=A098765432",
    origin + "/rooms/?code=K7M4X",
    "https://example.net/rooms?code=K7M4X",
  ]) assert.equal(isGroupInviteUrl(value, origin), false);
  for (const bad of ["", "a0", "K7M4@", "../K7M4X", "K7M4X#token=a"]) assert.equal(groupInviteUrl(origin, bad), "");
  for (const badBase of ["", "file:///example", "https://user:pass@example.com", origin + "/unexpected"]) {
    assert.equal(groupInviteUrl(badBase, "K7M4X"), "");
  }
});
