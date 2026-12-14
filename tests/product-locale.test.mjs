import { test } from "node:test";
import assert from "node:assert/strict";
import { PRODUCT_LOCALES, LOCALE_TAG, isProductLocale } from "../src/product/locale.ts";

test("the supported locales are exact and each has an Intl tag", () => {
  assert.deepEqual(PRODUCT_LOCALES, ["ru", "kk", "en"]);
  assert.deepEqual(Object.keys(LOCALE_TAG), PRODUCT_LOCALES);
  for (const language of PRODUCT_LOCALES) {
    const tag = LOCALE_TAG[language];
    assert.ok(isProductLocale(language));
    assert.ok(Intl.NumberFormat.supportedLocalesOf([tag]).includes(tag));
    assert.ok(new Intl.DateTimeFormat(tag).format(new Date("2027-12-14")));
  }
  for (const unsupported of [null, undefined, "en-GB", "RU", "ru-x-default", {}, []]) {
    assert.equal(isProductLocale(unsupported), false);
  }
});
