import { expect } from "@playwright/test";

export async function roomsBrowser(origin, browser, legacy) {
  const organizer = await legacy.context().newPage();
  const guest = await browser.newPage({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });
  try {
    await organizer.goto(origin + "/rooms?mode=create");
    await organizer.getByLabel("Название комнаты").fill("Ёлка у друзей");
    await organizer.getByLabel("Твоё имя").fill("Женя");
    await organizer.getByRole("button", { name: "Продолжить", exact: true }).click();
    await organizer.getByLabel("Бюджет").fill("5 000 ₸");
    await organizer.getByRole("button", { name: "Продолжить без даты" }).click();
    await expect(organizer.getByRole("radio", { name: /^На сайте/ })).toBeChecked();
    await expect(organizer.getByText(/Без даты обмена/)).toBeVisible();
    await organizer.getByRole("radio", { name: /^На сайте/ }).check();
    await organizer.getByRole("button", { name: "Создать комнату", exact: true }).click();
    await expect(organizer.getByText("Ёлка у друзей", { exact: true })).toBeVisible();
    await organizer.getByText(/Управление комнатой/).click();
    await expect(organizer.getByRole("textbox", { name: "Код комнаты", exact: true })).toHaveValue(/^[2-9A-HJ-NP-Z]{5}$/);
    await expect(organizer.getByLabel("Твоя личная ссылка восстановления")).toHaveValue(/#token=[\w-]{43}$/);

    await guest.goto(await organizer.getByLabel("Ссылка для группы").inputValue());
    await guest.getByLabel("Твоё имя").fill("Саша");
    await guest.getByRole("button", { name: "Войти в комнату" }).click();
    await expect(guest.locator(".envelope")).toHaveCount(2, { timeout: 12_000 });
    await organizer.getByRole("button", { name: "Провести жеребьёвку" }).click();
    await organizer.getByRole("button", { name: "Да, провести" }).click();
    await expect(organizer.getByText(/Ты даришь:/)).toContainText("Саша");
    await guest.getByRole("button", { name: "Обновить комнату" }).click();
    await expect(guest.getByText(/Ты даришь:/)).toContainText("Женя");
    await expect.poll(() => guest.evaluate(() => document.documentElement.scrollWidth <= innerWidth)).toBe(true);
    await legacy.goto(origin);
    await expect(legacy.locator(".envelope")).toHaveCount(3);
    console.log("Passed: create and join UI, host approval, online draw, simultaneous 9H session");
  } finally {
    await organizer.close();
    await guest.close();
  }
}
