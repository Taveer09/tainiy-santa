import assert from "node:assert/strict";
import { pathToFileURL } from "node:url";
import { chromium, expect } from "@playwright/test";

export async function productBrowser(base, browser, { checkRoom = false, capture } = {}) {
  const origin = new URL(base).origin;
  assert.match(origin, /^http:\/\/127\.0\.0\.1:[0-9]+$/, "requires an isolated test server");
  const phoneContext = await browser.newContext({
    viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true, acceptDownloads: true,
  });
  const desktop = checkRoom ? await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true }) : null;
  try {
    const phone = await phoneContext.newPage();
    const requests = [];
    phone.on("request", request => requests.push({ url: request.url(), type: request.resourceType() }));
    await phone.goto(origin + "/demo");
    await expect(phone.getByRole("heading", { name: "Демо: Тайный Санта" })).toBeVisible();
    await phone.getByRole("combobox", { name: "Язык" }).selectOption("kk");
    await expect(phone.getByRole("heading", { name: "Демо: Құпия Санта" })).toBeVisible();
    await phone.reload();
    await expect(phone.locator("html")).toHaveAttribute("lang", "kk");
    await expect(phone.getByRole("heading", { name: "Демо: Құпия Санта" })).toBeVisible();
    await expect.poll(() => phone.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await phone.getByRole("combobox", { name: "Тіл" }).selectOption("en");
    await expect(phone.locator("html")).toHaveAttribute("lang", "en");
    await phone.getByRole("button", { name: "Create demo group" }).click();
    await phone.getByRole("button", { name: "Add a demo participant" }).click();
    await phone.getByRole("button", { name: "Add a demo participant" }).click();
    await phone.getByLabel("What would you like?").fill("Warm cocoa");
    await phone.getByRole("button", { name: "Save wish" }).click();
    await phone.getByRole("button", { name: "Run demo draw" }).click();
    await phone.getByRole("button", { name: "See my recipient" }).click();
    await phone.getByRole("button", { name: "Choose: Cocoa" }).click();
    await phone.getByLabel("Anonymous question").fill("Do you like cocoa?");
    await phone.getByRole("button", { name: "Send", exact: true }).click();
    await expect(phone.getByRole("button", { name: "Mark as received" })).toBeDisabled();
    await phone.getByRole("button", { name: "Mark as bought" }).click();
    await phone.getByRole("button", { name: "Mark as received" }).click();
    await phone.getByRole("radio", { name: "Айша" }).check();
    await phone.getByRole("button", { name: "Save guess" }).click();
    await expect(phone.getByText(/Your Santa:/)).toHaveCount(0);
    await phone.getByRole("button", { name: "Reveal the demo pairs" }).click();
    await expect(phone.getByText(/Your Santa:/)).toBeVisible();
    await phone.getByLabel("Thank-you note").fill("Thanks!");
    await phone.getByRole("button", { name: "Send thanks" }).click();
    await expect(phone.getByRole("status")).toContainText("Demo complete.");
    await capture?.(phone, "product-demo-mobile");
    await phone.getByRole("button", { name: "Start over" }).click();
    await expect(phone.getByRole("button", { name: "Create demo group" })).toBeVisible();
    assert.equal(requests.some(request => {
      const url = new URL(request.url);
      return url.pathname.startsWith("/api/") || url.origin !== origin;
    }), false, JSON.stringify(requests));
    console.log("Product demo: completed 11 ordinary UI stages, all 3 languages, 320px no overflow, no external or application API requests.");

    if (desktop) {
      const host = await desktop.newPage();
      await host.goto(origin + "/rooms?mode=create");
      await host.getByLabel("Название комнаты").fill("Свежий снег");
      await host.getByLabel("Твоё имя").fill("Женя");
      await host.getByRole("button", { name: "Продолжить", exact: true }).click();
      await host.getByLabel("Дата обмена").fill("2027-12-25");
      await host.getByRole("button", { name: "Продолжить", exact: true }).click();
      await host.getByRole("button", { name: "Создать комнату", exact: true }).click();
      const link = host.getByRole("textbox", { name: "Ссылка для группы", exact: true });
      await expect(link).toHaveValue(/\/rooms\?code=[A-Z0-9]{5}$/, { timeout: 15_000 });
      const publicInvite = await link.inputValue();

      const calendarButton = host.getByRole("button", { name: "В календарь (.ics)", exact: true });
      const calendarDownload = host.waitForEvent("download");
      await calendarButton.click();
      const calendar = await calendarDownload;
      assert.equal(calendar.suggestedFilename(), "tainiy-santa.ics");
      const calendarContent = await calendar.createReadStream().then(async stream => {
        let text = "";
        for await (const bytes of stream) text += bytes.toString("utf8");
        return text;
      });
      assert.match(calendarContent, /^BEGIN:VCALENDAR/);
      assert.match(calendarContent, /DTSTART;VALUE=DATE:20271225/);
      assert(!calendarContent.includes(new URL(publicInvite).searchParams.get("code")), "calendar must not include invite credentials");

      await host.getByRole("button", { name: "Показать QR", exact: true }).click();
      await expect(host.getByRole("img", { name: "QR-код приглашения в комнату", exact: true })).toBeVisible();
      const svgDownload = host.waitForEvent("download");
      await host.getByRole("button", { name: "Скачать QR (.svg)", exact: true }).click();
      assert.equal((await svgDownload).suggestedFilename(), "tainiy-santa-invite.svg");
      const guest = await phoneContext.newPage();
      await guest.goto(publicInvite);
      assert.equal((await guest.locator("input[name=code]").inputValue()).toUpperCase(), new URL(publicInvite).searchParams.get("code"));
      await host.getByRole("button", { name: "Скрыть QR", exact: true }).click();
      console.log("Room UI: local QR and calendar files downloaded; public link opens invitation and prefills the expected code.");
    }
  } finally {
    await desktop?.close();
    await phoneContext.close();
  }
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
  try {
    await productBrowser(process.env.SANTA_PRODUCT_ORIGIN || "http://127.0.0.1:3396", browser, {
      checkRoom: process.env.SANTA_PRODUCT_CHECK_ROOM === "1",
    });
  } finally {
    await browser.close();
  }
}
