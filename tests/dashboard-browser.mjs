import assert from "node:assert/strict";
import { chromium, expect, webkit } from "@playwright/test";

export async function dashboardBrowser(origin, browser) {
  assert.match(origin, /^http:\/\/127\.0\.0\.1:[0-9]+$/);
  const host = await browser.newPage({ viewport: { width: 1280, height: 840 } });
  const guest = await browser.newPage({ viewport: { width: 320, height: 750 }, hasTouch: true, reducedMotion: "reduce" });
  const errors = [];
  for (const page of [host, guest]) {
    page.on("pageerror", error => errors.push(error.message));
    await page.route("**/*", route => new URL(route.request().url()).origin === origin ? route.continue() : route.abort());
  }
  try {
    await host.goto(origin);
    const primary = host.locator("[data-ux-landing]");
    await expect(primary.getByRole("link", { name: "Создать комнату" })).toBeVisible();
    await expect(primary.getByRole("link", { name: "Войти по коду" })).toBeVisible();
    await expect(primary.locator('a[href="/demo"]')).toBeVisible();
    const create = await host.request.post(origin + "/api/rooms/create", { headers: { origin }, data: {
      title: "Комната для UI-проверки", name: "Организатор", exchangeDate: "2024-01-01", budget: "3000 ₸", drawing: true,
    } });
    assert.ok(create.ok());
    const { room } = await create.json();
    await host.goto(origin + "/rooms/" + room);
    const dash = host.locator("[data-ux-dashboard]");
    await expect(dash).toHaveAttribute("data-ux-stage", "preparing");
    await expect(dash.locator("progress")).toHaveJSProperty("value", 0);
    await dash.getByRole("button", { name: "Пригласить друга" }).click();
    await expect(host.locator("#room-organizer")).toBeFocused();
    const invite = host.getByRole("textbox", { name: "Ссылка для группы", exact: true });
    await expect(invite).toHaveValue(/code=[A-Z0-9]{5}$/);
    const url = await invite.inputValue();
    const code = new URL(url).searchParams.get("code");
    const draw = host.getByRole("button", { name: "Провести жеребьёвку", exact: true });
    await expect(draw).toBeDisabled();
    assert.ok((await guest.request.post(origin + "/api/rooms/join", { headers: { origin }, data: { code, name: "Участник" } })).ok());
    await host.bringToFront();
    await expect(draw).toBeEnabled({ timeout: 10_000 });
    await guest.goto(origin + "/rooms/" + room);
    const guestDash = guest.locator("[data-ux-dashboard]");
    await guestDash.getByRole("button", { name: "Заполнить вишлист" }).tap();
    await expect(guest.locator("#my-wishlist-title")).toBeFocused();
    await guest.getByRole("checkbox").first().check();
    await guest.getByRole("button", { name: "Сохранить вишлист", exact: true }).tap();
    await expect(guest.getByText("Вишлист сохранён", { exact: true })).toBeVisible();
    await guest.goto(origin + "/rooms/" + room);
    await expect(guestDash.locator("progress")).toHaveJSProperty("value", 1);
    await expect(guestDash.locator("progress")).toHaveJSProperty("max", 2);
    await expect.poll(() => guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await host.bringToFront();
    await draw.click();
    await host.getByRole("button", { name: "Да, провести", exact: true }).click();
    await expect(dash).toHaveAttribute("data-ux-stage", "day");
    await dash.getByRole("button", { name: "К раскрытию пар", exact: true }).click();
    await expect(host.locator("#room-exchange")).toBeFocused();
    await host.goto(origin);
    const recent = primary.getByRole("link", { name: "Вернуться в комнату", exact: true });
    await expect(recent).toHaveAttribute("href", "/rooms/" + room);
    const saved = await host.evaluate(() => localStorage.getItem("santa:last-room"));
    assert.equal(saved, room);
    // Same browser bookmark in a context whose credentials have expired.
    await host.context().clearCookies();
    const denied = host.waitForResponse(response => response.url().endsWith("/" + room + "/class") && response.status() === 401);
    await host.reload();
    await denied;
    await expect(recent).toHaveCount(0);
    await expect.poll(() => host.evaluate(() => localStorage.getItem("santa:last-room"))).toBe(null);
    assert.deepEqual(errors, []);
    console.log("Passed: first-screen CTAs, host/member focus, wishlist progress, server reveal readiness, touch no overflow, validated bookmark and stale-cookie cleanup.");
  } finally {
    await host.close();
    await guest.close();
  }
}

if (process.env.SANTA_DASHBOARD_ORIGIN) {
  const browser = process.env.SANTA_DASHBOARD_ENGINE === "webkit" ? await webkit.launch() :
    await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM, args: ["--disable-dev-shm-usage"] });
  try { await dashboardBrowser(process.env.SANTA_DASHBOARD_ORIGIN, browser); }
  finally { await browser.close(); }
}
