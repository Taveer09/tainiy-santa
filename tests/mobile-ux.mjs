import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, expect } from "@playwright/test";

const phones = [[320, 640], [375, 667], [390, 844], [430, 932], [844, 390]];
const locales = ["ru", "kk", "en"];

function localServer(value) {
  const url = new URL(value);
  assert(url.protocol === "http:" && url.hostname === "127.0.0.1" && url.port &&
    url.pathname === "/" && !url.username && !url.password && !url.search && !url.hash,
  "Mobile UX verification runs only against a disposable loopback server");
  return url.origin;
}

async function box(locator) {
  return locator.evaluate(node => {
    const bounds = node.getBoundingClientRect();
    const css = getComputedStyle(node);
    return {
      left: bounds.left, right: bounds.right, top: bounds.top, bottom: bounds.bottom,
      width: bounds.width, height: bounds.height, font: parseFloat(css.fontSize),
      position: css.position, endPadding: parseFloat(css.paddingInlineEnd),
      viewport: document.documentElement.clientWidth,
    };
  });
}

const fits = b => b.left >= -1 && b.right <= b.viewport + 1;

export async function mobileUxSmoke(base, browser, { reportOnly = false, screenshots, room = false } = {}) {
  const origin = localServer(base);
  const found = [];
  const require = (condition, problem) => {
    if (condition) return;
    found.push(problem);
    if (!reportOnly) assert.fail(problem);
  };
  const capture = async (page, name) => {
    if (!screenshots) return;
    await mkdir(screenshots, { recursive: true });
    await page.screenshot({ path: path.join(screenshots, name + ".png"), animations: "disabled" });
  };
  const phone = async ([width, height], locale) => {
    const context = await browser.newContext({
      viewport: { width, height }, isMobile: true, hasTouch: true, deviceScaleFactor: 1, reducedMotion: "reduce",
      serviceWorkers: "block",
    });
    await context.route("**/*", route => {
      const url = new URL(route.request().url());
      return url.origin === origin || ["blob:", "data:"].includes(url.protocol) ? route.continue() : route.abort();
    });
    await context.addInitScript(locale => localStorage.setItem("santa:locale", locale), locale);
    return context;
  };
  let checked = 0;
  for (const locale of locales) {
    const context = await phone(phones[0], locale);
    try {
      const page = await context.newPage();
      await page.goto(origin + "/rooms?code=K7M4X", { waitUntil: "domcontentloaded" });
      for (const size of phones) {
        await page.setViewportSize({ width: size[0], height: size[1] });
        await expect(page.locator("html")).toHaveAttribute("lang", locale);
        await expect(page.locator("input[name=code]")).toHaveValue("K7M4X");
        const name = page.locator(".room-form input[name=name]");
        await name.tap();
        await expect(name).toBeFocused();
        await name.fill("Synthetic guest");
        await expect(name).toHaveValue("Synthetic guest");
        await name.blur();
        await page.evaluate(() => document.fonts.ready);
        const bounds = await Promise.all([
          box(name), box(page.locator(".room-form button.primary").last()), box(page.locator(".statusline .switch").first()),
          box(page.locator(".vinyl")),
        ]);
        const label = locale + " at " + size.join("×");
        require(bounds.slice(0, 3).every(fits), label + ": an interactive control crosses the viewport");
        require(bounds.slice(0, 3).every(b => b.height >= 43.5), label + ": a control is under 44px");
        require(bounds[3].position !== "fixed", label + ": floating player can cover mobile actions");
        require(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1),
          label + ": horizontal document overflow");
        if (locale === "ru" && [390, 844].includes(size[0])) await capture(page, `mobile-${size[0]}-join`);
        checked++;
      }
    } finally { await context.close(); }
  }

  const context = await phone([320, 500], "kk");
  let measurements;
  try {
    const page = await context.newPage();
    await page.goto(origin + "/rooms?mode=create");
    await expect(page.locator("html")).toHaveAttribute("lang", "kk");
    if (await page.locator(".santa-setup").count()) {
      await page.locator('input[name=title]').fill("Synthetic invite test");
      await page.locator('input[name=name]').fill("Synthetic organizer");
      await page.locator(".santa-setup button.primary").last().tap();
    }
    const options = page.locator("details:has(select[name=timezone]) > summary");
    await options.tap();
    const timezone = await box(page.locator('select[name=timezone]'));
    const date = await box(page.locator('input[name=drawDate]'));
    const disclosure = await box(options);
    require([timezone, date, disclosure].every(fits), "320px schedule controls cross the safe content width");
    require(timezone.font >= 16 && date.font >= 16, "320px native controls below the mobile focus-zoom threshold");
    require([timezone, date, disclosure].every(b => b.height >= 43.5), "320px schedule controls under 44px");
    await capture(page, "mobile-320-schedule");
    measurements = { timezone: timezone.font, disclosure: disclosure.height };

    if (room) {
      const title = "SyntheticRoomTitle".repeat(3);
      const response = await page.request.post(origin + "/api/rooms/create", { headers: { origin }, data: {
        title, name: "Synthetic organizer with a long display name", exchangeDate: "2030-12-25", budget: "",
        timezone: "Asia/Almaty", drawing: true,
      } });
      assert(response.ok(), "isolated synthetic room fixture must be accepted");
      const { room: id } = await response.json();
      assert.match(id, /^[a-f0-9-]{36}$/);
      await page.goto(origin + "/rooms/" + id);
      await expect(page.locator(".bar .brand")).toHaveText(title);
      const brand = await box(page.locator(".bar .brand"));
      const logout = await box(page.locator(".bar .quiet").first());
      require(fits(brand) && fits(logout), "320px long room name pushes the sign-out control off-screen");
      await capture(page, "mobile-320-long-room-name");

      // Simulate only the legacy-format code in the real room's organizer response.
      // The actual room owner, authentication, rendering and focus remain live.
      await page.route("**/api/rooms/" + id + "/manage", async route => {
        if (route.request().method() !== "GET") return route.continue();
        const res = await route.fetch();
        if (!res.ok()) return route.fulfill({ response: res });
        return route.fulfill({ response: res, json: { ...(await res.json()), code: "AB12CD34EF" } });
      });
      await page.reload();
      const dialog = page.locator(".room-code-dialog");
      await expect(dialog).toBeVisible();
      await expect.poll(() => dialog.evaluate(node => node.contains(document.activeElement))).toBe(true);
      const dialogBox = await box(dialog);
      require(fits(dialogBox) && dialogBox.top >= -1 && dialogBox.bottom <= 501, "320×500 legacy-code dialog clips outside the viewport");
      await capture(page, "mobile-320-modal");
      await page.keyboard.press("Escape");
      await expect(dialog).toBeHidden();
      // The tab order is stable across translations, but the UI can rename the tab.
      await page.locator("nav.tabs > button").nth(1).tap();
      const add = page.locator(".editor .add > button");
      await expect(add).toBeVisible();
      await add.tap();
      const remove = page.locator(".idea .quiet").first();
      const save = page.locator(".save");
      require((await box(remove)).height >= 43.5, "320px wishlist removal control under 44px");
      require((await box(save)).endPadding <= 24, "320px wishlist save bar loses space to the old player gutter");
      const text = page.locator(".idea input[type=text]").first();
      await text.tap();
      await expect(text).toBeFocused();
      require((await box(save)).position === "static", "320px sticky save bar sits above the keyboard on field focus");
      await page.setViewportSize({ width: 320, height: 340 });
      await text.scrollIntoViewIfNeeded();
      await expect(text).toBeInViewport();
      await expect(text).toBeFocused();
      await text.fill("Test wish");
      await text.blur();
      await page.setViewportSize({ width: 320, height: 500 });
      await capture(page, "mobile-320-wishlist");
      measurements.brandWidth = brand.width;
      measurements.signOutRight = logout.right;
      measurements.dialogHeight = dialogBox.height;
    }
  } finally { await context.close(); }
  const result = { checked, room, measurements, found };
  console.log(JSON.stringify(result));
  return result;
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
  try {
    await mobileUxSmoke(process.env.SANTA_MOBILE_ORIGIN || "http://127.0.0.1:3568", browser, {
      reportOnly: process.argv.includes("--baseline"),
      room: process.argv.includes("--room"),
      screenshots: process.env.SANTA_MOBILE_SCREENSHOTS,
    });
  } finally { await browser.close(); }
}
