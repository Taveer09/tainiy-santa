import { strict as assert } from 'node:assert';
import { test } from 'node:test';
import { BOARD_COPY, boardCopy } from '../src/product/board-copy.ts';

test('Board translations have matching keys and preserve interpolation placeholders', () => {
  const keys = Object.keys(BOARD_COPY.ru);
  assert.ok(keys.length >= 70);
  for (const language of ['ru', 'kk', 'en']) {
    assert.deepEqual(Object.keys(boardCopy(language)), keys);
    for (const key of keys) {
      const translation = boardCopy(language)[key];
      assert.ok(translation.trim(), language + ' missing ' + key);
      const placeholders = value => [...value.matchAll(/\{[a-z]+\}/g)].map(match => match[0]).sort();
      assert.deepEqual(placeholders(translation), placeholders(BOARD_COPY.ru[key]), language + ' ' + key);
    }
  }
  assert.equal(boardCopy('ru').mail, 'Почта');
  assert.equal(boardCopy('kk').mail, 'Пошта');
  assert.equal(boardCopy('en').mail, 'Mail');
});
