import assert from "node:assert/strict";
import { test } from "node:test";
import { ROOM_COPY, roomProblem, roomText } from "../src/product/room-copy.ts";

test("translated room controls have a complete key and template-variable match", () => {
  const base = ROOM_COPY.ru;
  const variables = value => [...value.matchAll(/\{([a-z]+)\}/gi)].map(match => match[1]).sort();
  for (const key of ["kk", "en"]) {
    assert.deepEqual(Object.keys(ROOM_COPY[key]), Object.keys(base));
    for (const [field, text] of Object.entries(ROOM_COPY[key])) {
      assert.equal(typeof text, "string");
      assert.ok(text.trim().length > 0);
      assert.deepEqual(variables(text), variables(base[field]));
    }
  }
  assert.equal(roomText(ROOM_COPY.en.roomSize, { count: 7 }), "In the room: 7");
  assert.equal(roomText(ROOM_COPY.kk.roomSize, { count: 7 }), "Бөлмеде: 7");
});

test("rooms preserve Russian errors and don't show untranslated fallback in Kazakh or English", () => {
  const sample = "Это имя уже есть в комнате. Другой текст.";
  assert.equal(roomProblem("ru", sample), sample);
  assert.equal(roomProblem("kk", sample), ROOM_COPY.kk.duplicate);
  assert.equal(roomProblem("en", sample), ROOM_COPY.en.duplicate);
  const unknown = "Этим текстом не нужно перегружать пользовательский интерфейс.";
  assert.equal(roomProblem("en", unknown), ROOM_COPY.en.genericError);
});
