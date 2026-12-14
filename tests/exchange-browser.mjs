import assert from "node:assert/strict";
import { expect } from "@playwright/test";
import sharp from "sharp";

/** Real browser actions after joining a synthetic two-member room, not a demo/API stub. */
export async function exchangeBrowser(origin, browser, capture = async () => {}) {
  assert.equal(new URL(origin).hostname, "127.0.0.1");
  const host = await browser.newPage({ viewport: { width: 1024, height: 800 } });
  const member = await browser.newPage({ viewport: { width: 320, height: 750 }, hasTouch: true, reducedMotion: "reduce" });
  const errors = [];
  for (const page of [host, member]) page.on("pageerror", error => errors.push(error.message));
  const button = (scope, name) => scope.getByRole("button", { name, exact: true });
  try {
    const rooms = origin + "/api/rooms/";
    const create = await host.request.post(rooms + "create", { headers: { origin }, data: {
      title: "Два конверта", name: "Снег", exchangeDate: "2024-01-01", budget: "3000 ₸", drawing: true,
    } });
    assert.ok(create.ok());
    const { room } = await create.json();
    const { code } = await (await host.request.get(rooms + room + "/manage")).json();
    assert.ok((await member.request.post(rooms + "join", { headers: { origin }, data: { code, name: "Ёлка" } })).ok());
    assert.ok((await host.request.post(rooms + room + "/manage", { headers: { origin }, data: { type: "draw" } })).ok());
    for (const page of [host, member]) {
      await page.goto(origin + "/rooms/" + room);
      await expect(page.getByText("Угадай Санту", { exact: true })).toBeVisible({ timeout: 20_000 });
      await expect(page.locator("[data-story-card]")).toHaveCount(0);
    }
    const giving = host.locator('[aria-label="Обмен подарками"]');
    const receiving = member.locator('[aria-label="Обмен подарками"]');
    await button(giving, "Подарок куплен").click();
    await button(giving, "Отметить отправку").click();
    await button(giving, "Чат с получателем").click();
    await giving.getByLabel("Сообщение").fill("С праздником!");
    await button(giving, "Отправить").click();
    await expect(giving.getByText("С праздником!")).toBeVisible();
    await button(receiving, "Чат с Сантой").tap();
    await expect(receiving.getByText("С праздником!")).toBeVisible();
    await button(receiving, "Я получил подарок").tap();
    await receiving.locator("summary").filter({ hasText: "Поблагодарить Санту" }).tap();
    await receiving.getByLabel("Записка Санте").fill("Как раз то, что хотелось!");
    const uploadPng = await sharp({ create: { width: 64, height: 32, channels: 3, background: "#b3332e" } }).png().toBuffer();
    const upload = receiving.locator('input[type="file"]');
    await expect(upload).toBeVisible();
    await upload.setInputFiles({ name: "gift.png", mimeType: "image/png", buffer: uploadPng });
    await expect(receiving.locator('img[src^="data:image/jpeg"]')).toBeVisible();
    // A bitmap decoder can fail under headless/WebKit or for some valid encodings.
    // The local DOM fallback still returns the same bounded JPEG.
    await member.evaluate(() => { window.createImageBitmap = () => Promise.reject(new DOMException("Test fallback", "EncodingError")); });
    await upload.setInputFiles({ name: "gift.png", mimeType: "image/png", buffer: uploadPng });
    await expect(receiving.locator('img[src^="data:image/jpeg"]')).toBeVisible();
    await button(receiving, "Поблагодарить Санту").tap();
    await expect(receiving.locator('img[src^="/api/"]')).toBeVisible();
    await button(giving, "Обновить").first().click();
    await expect(giving.getByText(/Как раз то/)).toBeVisible();
    await receiving.locator("select").selectOption({ label: "Снег" });
    await button(receiving, "Сохранить догадку").tap();
    await expect(button(receiving, "Сохранить догадку")).toBeDisabled();
    await expect(receiving.getByText("Сохранено")).toBeVisible();
    await capture(member, "exchange-private");
    await button(giving, "Раскрыть пары").click();
    await button(giving, "Да, раскрыть").click();
    await expect(giving.getByText("Ты не оставил догадку.")).toBeVisible();
    await button(giving, "Вскрыть праздничный конверт").click();
    const performance = giving.getByRole("dialog");
    await expect(performance).toBeVisible();
    await expect(performance.getByRole("heading", { name: "Ёлка", exact: true })).toHaveCount(0);
    await button(performance, "Сломать печать").press("Enter");
    await expect(performance.getByRole("heading", { name: "Ёлка", exact: true })).toBeFocused();
    await expect(performance.getByRole("listitem")).toHaveCount(2);
    await button(performance, "К итоговой открытке").click();
    await expect(performance).toBeHidden();
    await button(giving, "Повторить раскрытие").click();
    await expect(button(performance, "Сломать печать")).toBeFocused();
    await performance.press("Escape");
    await expect(performance).toBeHidden();
    await expect(button(giving, "Повторить раскрытие")).toBeFocused();
    await member.reload();
    await expect(receiving.getByText("Верно! Ты угадал Санту.")).toBeVisible();
    await button(receiving, "Подготовить карточку для Stories").tap();
    const story = receiving.locator("[data-story-card]");
    const link = story.locator("a[download]");
    await expect(link).toBeVisible({ timeout: 15_000 });
    const [download] = await Promise.all([member.waitForEvent("download", { timeout: 15_000 }), link.tap()]);
    assert.equal(download.suggestedFilename(), "tainiy-santa-story.png");
    const size = member.viewportSize();
    for (const width of [390, 1440]) {
      await member.setViewportSize({ width, height: 900 });
      await expect(story.locator("img")).toBeVisible();
      const layout = await story.evaluate(node => ({
        height: node.getBoundingClientRect().height,
        image: node.querySelector("img").getBoundingClientRect().width,
        copy: node.querySelector("p").getBoundingClientRect().width,
      }));
      assert(layout.height < 700 && layout.image <= 200 && layout.copy >= 150,
        `Stories preview must fit beside or above readable copy at ${width}px: ${JSON.stringify(layout)}`);
    }
    if (size) await member.setViewportSize(size);
    const stream = await download.createReadStream();
    const chunks = [];
    for await (const chunk of stream) chunks.push(chunk);
    const png = await sharp(Buffer.concat(chunks)).metadata();
    assert.deepEqual([png.format, png.width, png.height], ["png", 1080, 1920]);
    await download.delete();
    await capture(member, "exchange-reveal");
    for (const [locale, title] of [["ru","Обмен подарками"],["kk","Сыйлық алмасу"],["en","Gift exchange"]]) {
      await member.evaluate(code => localStorage.setItem("santa:locale",code), locale);
      await member.reload();
      const panel = member.locator(`[aria-label="${title}"]`);
      await expect(panel.locator("[data-story-card]")).toBeVisible({ timeout: 15_000 });
      await expect.poll(() => panel.evaluate(el => el.scrollWidth - el.clientWidth)).toBeLessThanOrEqual(1);
    }
    assert.deepEqual(errors, []);
    console.log("Passed: exchange UI, two contexts, touch, chat, thank-you photo, guess, reveal, 1080×1920 story, RU/KK/EN");
  } finally {
    await host.close();
    await member.close();
  }
}
