// Optional focused regression for the isolated local /rooms fixture. We use
// real sessions and draw state. The only invented product is an intercepted
// parser response: no DNS lookup, store, external AI, message to a real user,
// or production data is needed.
import assert from "node:assert/strict";
import { expect } from "@playwright/test";

export async function interactionBrowser(origin, browser) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:\d+$/, "local fixture only");
  const host = await browser.newPage({ viewport: { width: 375, height: 810 }, hasTouch: true });
  const friend = await browser.newContext();
  const capture = async (locator, name) => {
    const dir = process.env.SANTA_SCREENSHOTS;
    if (dir) await locator.screenshot({ path: dir + "/" + name + ".png", animations: "disabled" });
  };
  const errors = [];
  host.on("pageerror", error => errors.push(error.name));
  host.setDefaultTimeout(12_000);
  const btn = (scope, name) => scope.getByRole("button", { name, exact: true });
  try {
    await host.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
    const rooms = origin + "/api/rooms/";
    const created = await host.request.post(rooms + "create", { headers: { origin }, data: {
      title: "Синтетический обмен", name: "Лёд", exchangeDate: "2024-01-01", budget: "5 000 ₸", drawing: true,
    } });
    assert.ok(created.ok());
    const { room } = await created.json();
    const manage = rooms + room + "/manage";
    const { code } = await (await host.request.get(manage)).json();
    assert.ok((await friend.request.post(rooms + "join", { headers: { origin }, data: { code, name: "Мята" } })).ok());
    assert.ok((await host.request.post(manage, { headers: { origin }, data: { type: "draw" } })).ok());
    await host.goto(origin + "/rooms/" + room);
    const panel = host.locator(".exchange-panel");
    await expect(panel.getByText(/Анонимная почта отдельно/)).toBeVisible({ timeout: 20_000 });
    const input = panel.getByRole("textbox", { name: "Сообщение", exact: true });
    await btn(panel,"Чат с Сантой").tap();
    await input.fill("Чай с мятой");
    await btn(panel,"Чат с получателем").tap();
    await expect(input).toHaveValue("");
    await input.fill("Какой чай?");
    // Lose the response after the server accepted the message. The same
    // idempotency key must survive closing and reopening this conversation.
    const post = rooms + room + "/exchange/chat/recipient";
    await host.route(post, async route => {
      assert.ok((await route.fetch()).ok());
      await route.abort();
    }, { times: 1 });
    await btn(panel, "Отправить").tap();
    await expect(panel.getByRole("alert")).toContainText("подтвердить отправку");
    await btn(panel,"Чат с Сантой").tap();
    await expect(input).toHaveValue("Чай с мятой");
    await btn(panel,"Чат с получателем").tap();
    await expect(input).toHaveValue("Какой чай?");
    await input.press("Control+Enter");
    await expect(input).toHaveValue("");
    await expect(panel.locator(".exchange-chat .note")).toHaveCount(1);
    await capture(panel.locator(".exchange-chat"), "chat-retry");
    const transcript = await (await host.request.get(post)).json();
    assert.deepEqual(transcript.messages, [{ mine: true, body: "Какой чай?" }]);
    // Never tell the user to repeat an accepted action if only refresh failed.
    await host.route(rooms + room + "/exchange", route => route.abort(), { times: 1 });
    await btn(panel, "Подарок куплен").tap();
    await expect(panel.getByRole("alert")).toContainText("Изменение принято");
    await expect(btn(panel,"Подарок куплен")).toBeDisabled();
    await btn(panel, "Обновить").first().tap();
    await expect(btn(panel, "Отметить отправку")).toBeEnabled();
    await btn(panel, "Раскрыть пары").tap();
    await expect(btn(panel, "Отмена")).toBeFocused();
    await host.keyboard.press("Escape");
    await expect(btn(panel,"Раскрыть пары")).toBeFocused();
    await expect(panel.locator("[data-story-card]")).toHaveCount(0);
    await btn(host,"Открыть письмо").first().tap();
    const work = host.getByRole("region", { name: "Мастерская подарков" });
    await host.route(rooms + room + "/assistant", route => route.abort(), { times: 1 });
    await btn(work,"Подобрать подарок").tap();
    await btn(work,"Повторить подбор").tap();
    await expect(work.getByText("Подбор без ИИ")).toBeVisible();
    await btn(work,"Любит читать книги").tap();
    await expect(work.getByLabel("Что нравится получателю?")).toHaveValue("Любит читать книги");
    await btn(work,"Уточнить").tap();
    await expect(work.getByRole("listitem").first()).toContainText("Мягкая обложка");
    await btn(work,"Начать заново").tap();
    await btn(work,"Отмена").tap();
    await expect(work.getByRole("log")).toContainText("Любит читать книги");
    await capture(work, "interaction-ideas");
    await work.getByLabel("Регион покупок").selectOption("US");
    await expect(btn(work,"Найти наборы в бюджете")).toBeDisabled();
    await expect(work.getByText(/Для поиска в магазинах/)).toBeVisible();
    const comparison = host.getByTestId("market-comparison");
    await comparison.locator("summary").first().tap();
    await comparison.getByLabel("Что ищем").fill("https://example.invalid");
    await expect(comparison.getByText(/а не ссылку/)).toBeVisible();
    await comparison.getByLabel("Что ищем").fill("Блокнот");
    await comparison.getByLabel("Лимит, ₸").fill("5 000");
    await btn(comparison, "Найти предложения").tap();
    await expect(comparison.getByRole("status")).toContainText("Каталог недоступен");
    await capture(comparison, "interaction-catalogue");
    await host.getByRole("button", { name: "Мой вишлист" }).first().tap();
    await host.getByRole("button", { name: /Добавить идею/ }).tap();
    const title = host.locator(".idea").last().getByLabel("Название");
    const link = host.locator(".idea").last().getByLabel("Ссылка");
    await title.fill("Моё название");
    await link.fill("не-ссылка");
    await expect(host.getByText(/полную ссылку/)).toBeVisible();
    const url = "https://example.invalid/synthetic";
    await host.route(rooms + room + "/market/preview", route => route.fulfill({ json: {
      status: "found", product: { url, title: "Синтетический товар", store: null, imageUrl: null, priceMinor: 200000, currency: "KZT" },
    } }));
    await link.fill(url);
    const preview = host.getByTestId("product-preview");
    await expect(preview.getByText(/Твоё название не изменилось/)).toBeVisible();
    await expect(title).toHaveValue("Моё название");
    await title.fill("");
    await btn(preview, "Подставить название").tap();
    await expect(title).toHaveValue("Синтетический товар");
    await capture(host.locator(".idea").last(), "interaction-parser-synthetic");
    assert.deepEqual(errors, []);
    console.log("Passed: separate drafts, lost POST response/retry, partial write, cancel reveal, idea retry, unsupported region, unavailable shop, mocked title lookup.");
  } finally {
    await host.close();
    await friend.close();
  }
}
