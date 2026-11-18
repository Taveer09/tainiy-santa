import { chromium, expect } from "@playwright/test";

const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
try {
  const page = await browser.newPage();
  const origin = process.env.ROOM_TEST_ORIGIN ?? "http://127.0.0.1:3394";
  const roomId = "11111111-1111-4111-8111-111111111111";
  let attempts = 0;
  let stalled;
  await page.route("**/api/rooms/" + roomId + "/class", async route => {
    attempts++;
    if (attempts === 1) {
      stalled = route;
      return;
    }
    await route.fulfill({ json: { pending: true, title: "Тестовая комната" } });
  });
  await page.goto(origin + "/rooms/" + roomId);
  await expect(page.getByRole("status")).toContainText("Открываем комнату");
  await expect(page.getByRole("main").getByRole("alert")).toContainText("Сайт долго отвечает", { timeout: 15_000 });
  await expect(page.getByRole("status")).toHaveCount(0);
  await page.getByRole("button", { name: "Повторить", exact: true }).click();
  await expect(page.getByRole("status")).toContainText("Заявка отправлена");
  await expect(page.getByRole("main").getByRole("alert")).toHaveCount(0);
  await stalled?.abort().catch(() => undefined);
  console.log("Room loading timeout and successful retry passed");
} finally {
  await browser.close();
}
