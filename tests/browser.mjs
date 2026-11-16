import { chromium, expect } from "@playwright/test";

export async function browserSmoke(origin, tokens) {
  const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
  try {
    const phone = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    await Promise.all([phone, desktop].map(async (page, index) => {
      await page.goto(origin + "/join#token=" + tokens[index]);
      await expect(page.locator(".envelopes")).toBeVisible();
      await expect(page.locator(".envelope")).toHaveCount(3);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }));
    await phone.goto(origin + "/join#token=" + tokens[0]);
    await expect(phone.locator(".envelopes")).toBeVisible();
    await phone.goto(origin + "/join");
    await expect(phone.locator(".envelopes")).toBeVisible();
    const guest = await browser.newPage();
    await guest.goto(origin + "/join#token=" + tokens[0]);
    await expect(guest.getByRole("main").getByRole("alert")).toContainText("уже использована");
    await guest.close();
    const themeSwitch = phone.getByRole("button", { name: "Светлая тема" });
    await themeSwitch.click();
    await expect(themeSwitch).toHaveAttribute("aria-pressed", "true");
    await expect(phone.locator("html")).toHaveCSS("color-scheme", "light");
    await phone.reload();
    await expect(themeSwitch).toHaveAttribute("aria-pressed", "true");
    await expect(phone.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(desktop.locator("html")).toHaveCSS("color-scheme", "dark");
    if (process.env.SANTA_SCREENSHOTS) {
      await phone.screenshot({ path: process.env.SANTA_SCREENSHOTS + "/mobile.png", fullPage: true });
      await desktop.screenshot({ path: process.env.SANTA_SCREENSHOTS + "/desktop.png", fullPage: true });
    }
    await phone.getByRole("button", { name: "Мой вишлист" }).click();
    await phone.getByRole("button", { name: "Добавить идею" }).click();
    await phone.getByLabel("Название").last().fill("Книга");
    await phone.getByRole("button", { name: "Сохранить вишлист" }).click();
    await expect(phone.getByRole("status")).toHaveText("Вишлист сохранён");
    await desktop.getByRole("button", { name: /Аня/ }).click();
    await expect(desktop.getByText("Книга", { exact: true })).toBeVisible();
    await desktop.getByLabel("Анонимный вопрос").fill("Есть любимый автор?");
    await desktop.getByRole("button", { name: "Отправить вопрос" }).click();
    await expect(desktop.getByRole("heading", { name: "Почта" })).toBeVisible();
    await phone.getByRole("button", { name: "Почта", exact: true }).click();
    await phone.getByRole("button", { name: /Анонимный Санта/ }).click();
    await phone.getByLabel("Сообщение").fill("Подойдёт любая фантастика.");
    await phone.getByRole("button", { name: "Отправить", exact: true }).click();
    await expect(phone.getByText("Подойдёт любая фантастика.")).toBeVisible();
    await desktop.getByRole("button", { name: /Аня/ }).click();
    await expect(desktop.getByText("Подойдёт любая фантастика.")).toBeVisible();
    await phone.reload();
    await expect(phone.locator(".envelopes")).toBeVisible();
    await themeSwitch.click();
    await expect(themeSwitch).toHaveAttribute("aria-pressed", "false");
    await expect(phone.locator("html")).toHaveCSS("color-scheme", "dark");

    const music = phone.getByRole("button", { name: "Музыка", exact: true });
    const nextTrack = phone.getByRole("button", { name: "Следующая песня" });
    const audio = phone.locator(".vinyl > audio");
    await expect(audio).toHaveAttribute("src", "/music/jingle-bells.mp3");
    await music.click();
    await expect(music).toHaveAttribute("aria-pressed", "true");
    await nextTrack.click();
    await expect(audio).toHaveAttribute("src", "/music/vsevse.mp3");
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await music.click();
    await expect(music).toHaveAttribute("aria-pressed", "false");
    await nextTrack.click();
    await expect(audio).toHaveAttribute("src", "/music/vsevse-second-christmas.mp3");
    await expect(music).toHaveAttribute("aria-pressed", "false");
    await phone.reload();
    await expect(audio).toHaveAttribute("src", "/music/vsevse-second-christmas.mp3");
    await music.click();
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await nextTrack.click();
    await expect(audio).toHaveAttribute("src", "/music/jingle-bells.mp3");
    await phone.close();
    await desktop.close();

    const horrorPage = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    await horrorPage.goto(origin);
    await expect(horrorPage.locator("html")).toHaveAttribute("data-fx", "on");
    const record = horrorPage.getByRole("button", { name: "Музыка", exact: true });
    const skip = horrorPage.getByRole("button", { name: "Следующая песня" });
    const horror = horrorPage.locator("dialog.horror");
    await record.click();
    await expect(record).toHaveAttribute("aria-pressed", "true");
    await horrorPage.evaluate(() => { Math.random = () => 0; });
    for (let count = 0; count < 7; count++) await skip.click();
    await expect(horror).not.toBeVisible();
    await skip.click();
    await expect(horror).toBeVisible();
    await expect.poll(() => horror.locator("audio").evaluate(player => player.currentTime)).toBeGreaterThan(0);
    if (process.env.SANTA_SCREENSHOTS) {
      await horrorPage.screenshot({ path: process.env.SANTA_SCREENSHOTS + "/horror.png" });
    }
    await expect(horror).not.toBeVisible({ timeout: 10_000 });
    await expect(record).toHaveAttribute("aria-pressed", "true");
    await expect.poll(() => horror.locator("audio").evaluate(player => player.paused)).toBe(true);
    await expect(skip).toBeFocused();
    for (let count = 0; count < 8; count++) await skip.click();
    await expect(horror).not.toBeVisible();
  } finally {
    await browser.close();
  }
}
