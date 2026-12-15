import test from "node:test";
import assert from "node:assert/strict";
import {
  activatePostalSound, DEFAULT_POSTAL_AUDIO, isPostalCue, postalCue, readPostalAudioPreference,
  silencePostalSound,
} from "../src/app/postal-audio.ts";

test("postal sounds are off initially; consent and volume use strict storage parsing", () => {
  for (const raw of [null, "undefined", "1", "null", "[]", "", "{broken"]) {
    assert.deepEqual(readPostalAudioPreference(raw), DEFAULT_POSTAL_AUDIO);
  }
  assert.deepEqual(readPostalAudioPreference('{"enabled":"yes","volume":2}'), { enabled: false, volume: 1 });
  assert.deepEqual(readPostalAudioPreference('{"enabled":true,"volume":-0.1}'), { enabled: true, volume: 0 });
  assert.deepEqual(readPostalAudioPreference('{"enabled":true,"volume":0.73}'), { enabled: true, volume: 0.73 });
  assert.deepEqual(readPostalAudioPreference('{"enabled":true,"volume":"0.5"}'), { enabled: true, volume: DEFAULT_POSTAL_AUDIO.volume });
});

test("only declared postal cue keys are recognized, and server rendering creates no audio", async () => {
  for (const key of ["paper", "open", "seal", "type", "send", "receive", "bell", "reveal"]) assert.equal(isPostalCue(key), true);
  for (const key of [undefined, null, "", 1, "toString", "__proto__", "music", "localStorage"]) assert.equal(isPostalCue(key), false);
  assert.equal(await activatePostalSound(), false);
  assert.doesNotThrow(() => { postalCue("paper"); silencePostalSound(); });
});
