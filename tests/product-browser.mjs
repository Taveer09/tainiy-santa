import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

const origin = process.env.SANTA_PRODUCT_ORIGIN || "http://127.0.0.1:3396";
const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
try {
  const phone = await browser.newPage({ viewport: { width: 320, height: 740 }, isMobile: true, hasTouch: true, acceptDownloads: true });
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
  await phone.getByRole("button", { name: "Start over" }).click();
  await expect(phone.getByRole("button", { name: "Create demo group" })).toBeVisible();
  assert.equal(requests.some(request => {
    const url = new URL(request.url);
    return url.pathname.startsWith("/api/") || url.origin !== origin;
  }), false, JSON.stringify(requests));
  console.log("Product demo: completed 11 ordinary UI stages, all 3 languages, 320px no overflow, no external or application API requests.");

  // A running integration server may also have an independent PGlite rooms database.
  if (process.env.SANTA_PRODUCT_CHECK_ROOM === "1") {
    await phone.getByRole("combobox", { name: "Language" }).selectOption("ru");
    await phone.goto(origin + "/rooms?mode=create");
    await phone.getByLabel("Название комнаты").fill("Свежий снег");
    await phone.getByLabel("Твоё имя").fill("Женя");
    await phone.getByLabel("Дата обмена").fill("2027-12-25");
    await phone.getByRole("button", { name: "Создать комнату" }).click();
    await expect(phone.getByLabel("Ссылка для группы")).toHaveValue(/\/rooms\?code=[A-Z0-9]{5}$/);
    const publicInvite = await phone.getByLabel("Ссылка для группы").inputValue();
    await phone.getByRole("button", { name: "Показать QR" }).click();
    await expect(phone.getByRole("img", { name: "QR-код приглашения в комнату" })).toBeVisible();
    const download = phone.waitForEvent("download");
    await phone.getByRole("button", { name: "Скачать QR (.svg)" }).click();
    assert.equal((await download).suggestedFilename(), "tainiy-santa-invite.svg");
    const guest = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await guest.goto(publicInvite);
    assert.equal((await guest.getByLabel("Код комнаты").inputValue()).toUpperCase(), new URL(publicInvite).searchParams.get("code"));
    console.log("Room QR UI rendered and downloaded a local SVG; public invite opens room join and prefills the same code.");
  }
} finally {
  await browser.close();
}
