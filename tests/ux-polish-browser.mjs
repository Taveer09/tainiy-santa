import assert from "node:assert/strict";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import { chromium, firefox, webkit, expect } from "@playwright/test";

const raw = new URL(process.env.SANTA_UX_ORIGIN || "http://127.0.0.1:3568");
assert(raw.protocol === "http:" && raw.hostname === "127.0.0.1" && raw.port &&
  raw.pathname === "/" && !raw.username && !raw.password && !raw.search && !raw.hash,
"independent UX tests require a disposable localhost app and synthetic database");
const origin = raw.origin;
const out = path.resolve(process.env.SANTA_UX_DIR || "/tmp/tainiy-ux-evidence");
await mkdir(out, { recursive: true });
const engines = { chromium, firefox, webkit };
const engine = process.env.SANTA_UX_ENGINE || "chromium";
assert(engines[engine], "unsupported browser engine");
const browser = await engines[engine].launch({
  executablePath: engine === "chromium" ? process.env.SANTA_CHROMIUM : undefined,
});
const report = {
  engine, browserVersion: browser.version(),
  sizes: [],
  mobileLocales: [],
  flow: {},
  blockedExternal: 0,
};
const strict = process.env.SANTA_UX_STRICT === "1";
const screens = [[320, 740], [375, 812], [390, 844], [430, 932], [768, 1024], [1024, 768], [1440, 900], [1920, 1080]];
const routes = [["home", "/"], ["join", "/rooms"], ["create", "/rooms?mode=create"], ["demo", "/demo"]];
const button = (where, name) => where.getByRole("button", { name, exact: true });

async function context(width, height, locale = "ru") {
  const phone = width < 500;
  const instance = await browser.newContext({
    viewport: { width, height },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    serviceWorkers: "block",
    ...(phone ? { hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }) } : {}),
  });
  await instance.addInitScript(code => localStorage.setItem("santa:locale", code), locale);
  await instance.route("**/*", route => {
    const url = new URL(route.request().url());
    if (url.origin === origin || ["data:", "blob:"].includes(url.protocol)) return route.continue();
    report.blockedExternal += 1;
    return route.abort();
  });
  return instance;
}

async function capture(page, name) {
  assert.match(name, /^[a-z0-9-]+$/);
  await page.screenshot({ path: path.join(out, name + ".png"), animations: "disabled", fullPage: true });
}

async function visit(page, pathname) {
  assert((await page.goto(origin + pathname, { waitUntil: "load" }))?.ok());
  await expect(page.locator("main").first()).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  if (pathname === "/") await expect(page.locator("main").locator('a[href*="mode=create"]').first()).toBeVisible();
  if (pathname.startsWith("/rooms")) await expect(page.locator("main input:visible").first()).toBeEnabled();
}

async function dimensions(page) {
  return page.evaluate(() => {
    const root = document.documentElement;
    const main = document.querySelector("main");
    const actions = ["create", "join", "demo"].map(name => {
      const selector = name === "create" ? 'main a[href*="mode=create"]'
        : name === "join" ? 'main a[href="/rooms"], main a[href="/rooms?mode=join"]' : 'main a[href="/demo"]';
      const node = document.querySelector(selector);
      if (!node) return { name, present: false };
      const b = node.getBoundingClientRect();
      return { name, present: true, top: Math.round(b.top), bottom: Math.round(b.bottom), height: Math.round(b.height),
        width: Math.round(b.width), withinViewport: b.left >= -1 && b.right <= root.clientWidth + 1,
        aboveFold: b.height > 0 && b.top >= 0 && b.bottom <= innerHeight };
    });
    return { viewport: root.clientWidth, scrollWidth: root.scrollWidth, height: innerHeight,
      mainWidth: main?.getBoundingClientRect().width, actions };
  });
}

async function responsive() {
  for (const [width, height] of screens) {
    const c = await context(width, height);
    try {
      const page = await c.newPage();
      const errors = [];
      page.on("pageerror", error => errors.push(error.name));
      for (const [name, route] of routes) {
        await visit(page, route);
        report.sizes.push({ width, height, name, ...(await dimensions(page)), errors: [...errors] });
        if (width === 390 || width === 1440) await capture(page, `${width}-${name}`);
      }
      assert.deepEqual(errors, [], `uncaught JS on ${width}px`);
    } finally {
      await c.close();
    }
  }
  for (const locale of ["kk", "en"]) {
    for (const width of [320, 430]) {
      const c = await context(width, 820, locale);
      try {
        const page = await c.newPage();
        const errors = [];
        page.on("pageerror", error => errors.push(error.name));
        for (const [name, route] of routes) {
          await visit(page, route);
          await expect(page.locator("html")).toHaveAttribute("lang", locale);
          report.mobileLocales.push({ locale, width, name, ...(await dimensions(page)) });
        }
        assert.deepEqual(errors, [], `uncaught JS on ${width}px ${locale}`);
      } finally {
        await c.close();
      }
    }
  }
  if (strict) {
    for (const layout of [...report.sizes, ...report.mobileLocales]) {
      const frame = `${layout.name} on ${layout.width}×${layout.height}, ${layout.locale || "ru"}`;
      assert(layout.scrollWidth <= layout.viewport + 1, `page overflows: ${frame}`);
      if (layout.name === "home") for (const action of layout.actions) {
        assert(action.present && action.aboveFold && action.withinViewport && action.height >= 44 && action.width >= 44,
          `${action.name} is clipped, below the fold or undersized: ${frame}`);
      }
    }
  }
}

async function prepareCreation(page) {
  const form = page.locator("main form").first();
  const budget = form.locator('input[name="budget"]');
  await expect(form.locator('button.primary').first()).toBeEnabled();
  await form.locator('input[name="title"]').fill("Зимняя тестовая группа");
  await form.locator('input[name="name"]').fill("Организатор Демо");
  const wizard = !(await budget.isVisible());
  let stages = 1;
  if (wizard) {
    await button(form, "Продолжить").click();
    await expect(budget, "creation should reach step 2 after both required names are entered").toBeVisible();
    stages++;
  }
  await budget.fill("5000 ₸");
  await form.locator('input[name="exchangeDate"]').fill("2035-12-25");
  if (wizard) {
    await button(form, "Продолжить").click();
    stages++;
  }
  const online = form.getByRole("radio", { name: /^На сайте/ });
  if (strict) {
    assert.equal(stages, 3, "online room setup must expose the three guided stages");
    await expect(online).toBeChecked();
  }
  await online.check();
  return { stages, form };
}

async function motionPreferences() {
  const instance = await browser.newContext({
    viewport: { width: 390, height: 844 }, hasTouch: true, ...(engine === "firefox" ? {} : { isMobile: true }),
    reducedMotion: "reduce", serviceWorkers: "block",
  });
  try {
    await instance.addInitScript(() => localStorage.setItem("santa:locale", "ru"));
    const landing = await instance.newPage();
    await visit(landing, "/");
    const effects = landing.getByRole("button", { name: "эффекты", exact: true });
    const motion = landing.locator("button[data-motion-level]");
    await expect(landing.locator("html")).toHaveAttribute("data-fx", "off");
    await landing.emulateMedia({ reducedMotion: "no-preference" });
    await expect(landing.locator("html")).toHaveAttribute("data-fx", "on");
    await expect(motion).toHaveAttribute("data-motion-level", "auto");
    await motion.tap();
    await expect(motion).toHaveAttribute("data-motion-level", "lite");
    await expect(landing.locator("html")).toHaveAttribute("data-motion", "lite");
    await landing.reload({ waitUntil: "load" });
    await expect(motion).toHaveAttribute("data-motion-level", "lite");
    await effects.tap();
    await expect(landing.locator("html")).toHaveAttribute("data-fx", "off");
    await expect(motion).toBeDisabled();
    report.flow.motionPreferences = true;
  } finally { await instance.close(); }
}

async function postalDesk() {
  const c = await context(320, 740);
  try {
    const page = await c.newPage();
    const assertions = [];
    page.on("pageerror", error => assertions.push(error.name));
    await visit(page, "/");
    const postcard = page.locator("main button[data-postcard]");
    await expect(postcard).toHaveAttribute("aria-expanded", "false");
    const sampleId = await postcard.getAttribute("aria-controls");
    assert.match(sampleId ?? "", /^[a-z][a-z0-9-]+$/);
    const example = page.locator("#" + sampleId);
    const front = postcard.locator("img");
    await expect(front).toBeVisible();
    await expect(example).toBeHidden();
    await postcard.focus();
    await postcard.press("Space");
    await expect(postcard).toHaveAttribute("aria-expanded", "true");
    await expect(postcard).toBeFocused();
    await expect(example).toBeVisible();
    await expect(front).toBeHidden();
    await postcard.tap();
    await expect(postcard).toHaveAttribute("aria-expanded", "false");
    await expect(front).toBeVisible();
    await expect(example).toBeHidden();
    assert.deepEqual(assertions, []);
    await visit(page, "/rooms?mode=create");
    const form = page.locator("form.room-form");
    const route = page.locator(".dispatch-route");
    await expect(route.locator('[aria-current="step"]')).toContainText("Группа");
    await button(form, "Продолжить").click();
    await expect(form.locator('[name="title"]')).toBeFocused();
    await form.locator('[name="title"]').fill("Учебная почта");
    await form.locator('[name="name"]').fill("Организатор");
    await button(form, "Продолжить").click();
    await expect(route.locator('[aria-current="step"]')).toContainText("Даты");
    await expect(page.locator('[data-step-focus]')).toBeFocused();
    await button(form, "Продолжить без даты").click();
    await expect(route.locator('[aria-current="step"]')).toContainText("Жеребьёвка");
    await button(form, "Назад").click();
    await button(form, "Назад").click();
    await expect(form.locator('[name="title"]')).toHaveValue("Учебная почта");
    await page.locator(".room-tabs > button").last().click();
    await expect(page.locator(".dispatch-ticket")).toContainText("Входящий талон");
    await expect(page.locator('input[name="code"]')).toBeEnabled();

    await visit(page, "/demo");
    await expect(page.locator(".demo-manifest [aria-current]")).toContainText("Создай группу");
    await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
    await button(page, "Создать демогруппу").click();
    await expect(page.locator("#demo-stage")).toBeFocused();
    await expect(page.locator(".demo-manifest [aria-current]")).toContainText("Пригласи участников");
    await expect(page.getByRole("progressbar")).toHaveAttribute("value", "1");
    await button(page, "Начать заново").click();
    await expect(page.locator("#demo-stage")).toBeFocused();
    await expect(page.getByRole("progressbar")).toHaveAttribute("value", "0");
    report.flow.postalDesk = true;
  } finally { await c.close(); }
}

async function userJourney() {
  const host = await context(1440, 900);
  const guest = await context(390, 844);
  try {
    const h = await host.newPage();
    const g = await guest.newPage();
    const runErrors = [];
    for (const page of [h, g]) page.on("pageerror", error => runErrors.push(error.name));
    const surveyStart = performance.now();
    await visit(h, "/");
    const create = h.locator('main a[href*="mode=create"]').first();
    await expect(create).toBeVisible();
    report.flow.homeActionReadyMs = Math.round(performance.now() - surveyStart);
    const tabOrder = [];
    for (let i = 0; i < 6; i++) {
      await h.keyboard.press("Tab");
      tabOrder.push(await h.evaluate(() => ({
        tag: document.activeElement?.tagName,
        label: document.activeElement?.getAttribute("aria-label"),
        text: document.activeElement?.textContent?.trim().slice(0, 55),
      })));
    }
    report.flow.firstKeyboardStops = tabOrder;
    let createHasFocus = await create.evaluate(node => node === document.activeElement);
    for (let i = 0; i < 20 && !createHasFocus; i++) {
      await h.keyboard.press("Shift+Tab");
      createHasFocus = await create.evaluate(node => node === document.activeElement);
    }
    assert(createHasFocus, "main create-room action is not reachable by keyboard");
    const createStart = performance.now();
    await h.keyboard.press("Enter");
    await expect(h).toHaveURL(/\/rooms\?mode=create$/);
    report.flow.keyboardOpensCreate = true;
    const { stages, form } = await prepareCreation(h);
    await button(form, "Создать комнату").click();
    const shared = h.getByRole("textbox", { name: "Ссылка для группы", exact: true });
    await expect(shared).toHaveValue(/\/rooms\?code=[A-Z0-9]{5}$/, { timeout: 20_000 });
    report.flow.createReadyMs = Math.round(performance.now() - createStart);
    report.flow.createFormStages = stages;
    const joinUrl = new URL(await shared.inputValue());
    assert.equal(joinUrl.origin, origin);
    assert(!joinUrl.hash && joinUrl.searchParams.has("code"), "join URL is not a personal recovery link");
    const roomUrl = h.url();
    await capture(h, "host-created");
    const joinStart = performance.now();
    await g.goto(joinUrl.href);
    const code = g.locator('input[name="code"]');
    await expect(code).toHaveValue(joinUrl.searchParams.get("code"));
    await expect(button(g, "Войти в комнату")).toBeEnabled();
    await g.locator('input[name="name"]').fill("Участник Демо");
    await button(g, "Войти в комнату").tap();
    await expect(g.locator(".envelope")).toHaveCount(2, { timeout: 20_000 });
    report.flow.joinReadyMs = Math.round(performance.now() - joinStart);
    report.flow.joinPrefillsCode = true;
    await capture(g, "participant-joined");
    await h.goto(origin + "/");
    const returnAtHome = h.locator(`main a[href="${new URL(roomUrl).pathname}"]`).first();
    await expect(h.locator('main a[href*="mode=create"]').first()).toBeVisible();
    if (strict) await expect(returnAtHome).toBeVisible();
    report.flow.homeReturn = await returnAtHome.isVisible();
    if (!report.flow.homeReturn) await h.goto(origin + "/rooms");
    const returnLink = h.locator(`main a[href="${new URL(roomUrl).pathname}"]`).first();
    await expect(returnLink).toBeVisible();
    await returnLink.click();
    await expect(h.locator(".envelope")).toHaveCount(2);

    const draw = h.getByRole("button", { name: "Провести жеребьёвку", exact: true }).last();
    await expect(draw).toBeEnabled();
    await draw.click();
    await button(h, "Да, провести").click();
    await expect(h.getByText(/Ты даришь:/).first()).toContainText("Участник Демо");
    await button(g, "Обновить комнату").click();
    await expect(g.getByText(/Ты даришь:/).first()).toContainText("Организатор Демо");
    await expect(g.getByRole("button", { name: "Раскрыть пары", exact: true })).toHaveCount(0);
    const anonymous = await context(390, 844);
    try {
      const stranger = await anonymous.newPage();
      await stranger.addInitScript(id => localStorage.setItem("santa:last-room", id), new URL(roomUrl).pathname.split("/").at(-1));
      const privateResponse = stranger.waitForResponse(r => r.url() === origin + "/api" + new URL(roomUrl).pathname + "/class");
      await stranger.goto(roomUrl);
      assert.equal((await privateResponse).status(), 401, "anonymous room visitors must not receive a roster");
      await expect(stranger.getByText("Войди по коду комнаты или открой личную ссылку восстановления.")).toBeVisible();
      await expect(stranger.locator(".envelope")).toHaveCount(0);
      await expect(stranger.getByText(/Организатор Демо|Участник Демо|Ты даришь:/)).toHaveCount(0);
      await stranger.goto(origin + "/");
      await expect(stranger.locator(`main a[href="${new URL(roomUrl).pathname}"]`)).toHaveCount(0);
      report.flow.anonymousRoomView = "401; no room, participants or assignments rendered";
    } finally {
      await anonymous.close();
    }
    report.flow.separateHostAndMember = true;
    report.flow.returnedToExistingRoom = true;
    await capture(g, "participant-after-draw");
    await capture(h, "host-after-draw");
    assert.deepEqual(runErrors, []);
  } finally {
    await host.close();
    await guest.close();
  }
}

try {
  const failures = [];
  for (const [name, check] of [["flow", userJourney], ["responsive", responsive], ["postal-desk", postalDesk], ["motion-preferences", motionPreferences]]) {
    if (process.env.SANTA_UX_ONLY && process.env.SANTA_UX_ONLY !== name) continue;
    try { await check(); }
    catch (error) { failures.push(error); console.error(`${name}:`, error); }
  }
  if (failures.length) {
    report.failures = failures.map(error => error.message);
    throw new AggregateError(failures, "one or more independent UX checks failed");
  }
} finally {
  await writeFile(path.join(out, "report.json"), JSON.stringify(report, null, 2) + "\n");
  await browser.close();
}
console.log(`${report.engine} ${report.browserVersion}; widths: ${report.sizes.length}; additional locales: ${report.mobileLocales.length}; create ${report.flow.createReadyMs ?? "not run"} ms, join ${report.flow.joinReadyMs ?? "not run"} ms`);
