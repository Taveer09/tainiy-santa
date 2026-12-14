import { chromium, expect } from "@playwright/test";

export async function browserSmoke(origin, tokens) {
  const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
  try {
    const phoneContext = await browser.newContext({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
    const phone = await phoneContext.newPage();
    const desktop = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    // Keep native randomness during React hydration; the specific Horror roll is set after mount below.
    const warmup = await browser.newPage();
    // Dev servers compile the landing bundle on first use. Verify its hydration
    // first so invite redirects exercise sessions rather than a Fast Refresh race.
    await warmup.goto(origin + "/", { waitUntil: "domcontentloaded" });
    await expect(warmup.locator("html")).toHaveAttribute("data-fx", /^(on|off)$/);
    await warmup.goto(origin + "/join");
    await expect(warmup.getByText("Открой личную ссылку от организатора.", { exact: true })).toBeVisible();
    await warmup.close();
    for (const [index, page] of [phone, desktop].entries()) {
      await page.goto(origin + "/join#token=" + tokens[index]);
      await expect(page.locator(".envelopes")).toBeVisible();
      await expect(page.locator(".envelope")).toHaveCount(3);
      await expect.poll(() => page.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    }
    await phone.goto(origin + "/join#token=" + tokens[0]);
    await expect(phone.locator(".envelopes")).toBeVisible();
    await phone.goto(origin + "/join");
    await expect(phone.locator(".envelopes")).toBeVisible();
    const guest = await browser.newPage();
    await guest.goto(origin + "/join#token=" + tokens[0]);
    await expect(guest.locator(".envelopes")).toBeVisible();
    await guest.close();
    const themeSwitch = phone.getByRole("button", { name: "Светлая тема" });
    await themeSwitch.click();
    await expect(themeSwitch).toHaveAttribute("aria-pressed", "true");
    await expect(phone.locator("html")).toHaveCSS("color-scheme", "light");
    await phone.reload();
    await expect(themeSwitch).toHaveAttribute("aria-pressed", "true");
    await expect(phone.locator("html")).toHaveCSS("color-scheme", "light");
    await expect(desktop.locator("html")).toHaveCSS("color-scheme", "dark");
    const envelope = desktop.locator(".envelope").last();
    const hang = envelope.locator(".hang");
    await expect.poll(() => hang.evaluate(node => node.getAnimations().every(animation => animation.playState === "finished"))).toBe(true);
    for (let attempt = 0; attempt < 3; attempt++) {
      await envelope.hover();
      await expect(hang).toHaveCSS("opacity", "1");
      await desktop.mouse.move(0, 0);
      const opacities = await hang.evaluate(async node => {
        const samples = [];
        for (let frame = 0; frame < 8; frame++) {
          await new Promise(requestAnimationFrame);
          samples.push(getComputedStyle(node).opacity);
        }
        return samples;
      });
      expect(opacities).toEqual(Array(8).fill("1"));
    }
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
    await expect(audio).toHaveAttribute("src", "/music/jingle-bells.mp3?v=trim");
    await music.click();
    await expect(music).toHaveAttribute("aria-pressed", "true");
    await nextTrack.click();
    await expect(audio).toHaveAttribute("src", "/music/vsevse.mp3?v=trim");
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await music.click();
    await expect(music).toHaveAttribute("aria-pressed", "false");
    await nextTrack.click();
    await expect(audio).toHaveAttribute("src", "/music/vsevse-second-christmas.mp3?v=trim-3s");
    await expect(music).toHaveAttribute("aria-pressed", "false");
    await phone.reload();
    await expect(audio).toHaveAttribute("src", "/music/vsevse-second-christmas.mp3?v=trim-3s");
    await music.click();
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await nextTrack.click();
    await expect(audio).toHaveAttribute("src", "/music/jingle-bells.mp3?v=trim");
    await desktop.close();
    await expect(music).toHaveAttribute("aria-pressed", "true");
    await music.click();
    await expect(music).toHaveAttribute("aria-pressed", "false");
    await phone.reload();
    await expect(phone.locator(".envelopes")).toBeVisible();
    await themeSwitch.click();
    const html = phone.locator("html");
    await expect(html).toHaveCSS("color-scheme", "light");
    await music.click();
    await expect(music).toHaveAttribute("aria-pressed", "true");
    // An 18% roll succeeds with the 20% threshold and would fail at 15%.
    await phone.evaluate(() => { Math.random = () => .18; });
    for (let count = 0; count < 7; count++) await nextTrack.click();
    await expect(html).not.toHaveAttribute("data-horror", "on");
    await nextTrack.click();
    await expect(html).toHaveAttribute("data-horror", "on");
    await expect(phone.locator(".envelopes")).toBeVisible();
    await expect(phone.getByRole("dialog")).toHaveCount(0);
    await expect(nextTrack).toBeDisabled();
    await expect(music).toBeDisabled();
    await phone.keyboard.press("Escape");
    await expect(html).toHaveAttribute("data-horror", "on");
    await expect(audio).toHaveAttribute("src", "/music/vsevse-horror.mp3?v=3s");
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    if (process.env.SANTA_SCREENSHOTS) {
      await phone.screenshot({ path: process.env.SANTA_SCREENSHOTS + "/horror.png" });
    }
    await phone.getByRole("button", { name: "Мой вишлист" }).click();
    await expect(phone.getByRole("heading", { name: "Мой вишлист" })).toBeVisible();
    await expect(html).toHaveAttribute("data-horror", "on");
    await expect(html).not.toHaveAttribute("data-horror", "on", { timeout: 12_000 });
    await expect(html).toHaveCSS("color-scheme", "light");
    await expect(nextTrack).toBeEnabled();
    await expect(music).toBeEnabled();
    await expect(phone.getByRole("heading", { name: "Мой вишлист" })).toBeVisible();
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await expect(audio).not.toHaveAttribute("src", /vsevse-horror\.mp3/);
    for (let count = 0; count < 8; count++) await nextTrack.click();
    await expect(html).not.toHaveAttribute("data-horror", "on");
    const { roomsBrowser } = await import("./rooms-browser.mjs");
    await roomsBrowser(origin, browser, phone);
  } finally {
    await browser.close();
  }
}
