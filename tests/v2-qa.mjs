import assert from "node:assert/strict";
import { mkdir } from "node:fs/promises";
import path from "node:path";
import { pathToFileURL } from "node:url";
import { chromium, firefox, webkit, expect } from "@playwright/test";

const rooms = "/rooms";
const widths = [
  [320, 740],
  [390, 844],
  [768, 1000],
  [1024, 768],
  [1440, 900],
];
const paths = [
  ["home", "/"],
  ["legacy-join", "/join"],
  ["join-room", rooms],
  ["create-room", rooms + "?mode=create"],
];

function localOrigin(value) {
  const base = new URL(value);
  if (base.protocol !== "http:" || base.hostname !== "127.0.0.1" || !base.port || base.username || base.password
    || base.pathname !== "/" || base.search || base.hash) {
    throw new Error("QA checks require a disposable HTTP server on 127.0.0.1 with an explicit port.");
  }
  return base.origin;
}

export async function responsiveSmoke(base, options = {}) {
  const origin = localOrigin(base);
  const engine = options.engine ?? "chromium";
  const browserType = { chromium, firefox, webkit }[engine];
  assert(browserType, "unknown browser");
  const screenshots = options.screenshots;
  if (screenshots) await mkdir(screenshots, { recursive: true });
  const browser = await browserType.launch({
    executablePath: engine === "chromium" ? process.env.SANTA_CHROMIUM : undefined,
  });
  const report = [];
  try {
    for (const [width, height] of widths) {
      const mobile = width < 500;
      const context = await browser.newContext({
        viewport: { width, height },
        reducedMotion: "reduce",
        deviceScaleFactor: 1,
        ...(mobile ? { ...(engine === "firefox" ? {} : { isMobile: true }), hasTouch: true } : {}),
      });
      try {
        await context.route("**/*", route => {
          const resource = new URL(route.request().url());
          return resource.origin === origin || ["data:", "blob:"].includes(resource.protocol)
            ? route.continue()
            : route.abort();
        });
        const page = await context.newPage();
        const errors = [];
        page.on("pageerror", e => errors.push(e.message));
        for (const [name, pathname] of paths) {
          const response = await page.goto(origin + pathname, { waitUntil: "load" });
          assert(response?.ok(), `${name} route should load`);
          await expect(page.locator("main").first()).toBeVisible();
          if (name === "join-room" || name === "create-room") {
            // There is one visible primary action in the current create/join form. Wait
            // for hydration — it starts disabled and should not need an arbitrary delay.
            await expect(page.locator("main form button[type=submit], main form button.primary").first()).toBeEnabled();
          }
          await page.evaluate(() => document.fonts.ready);
          const dimensions = await page.evaluate(() => ({
            viewport: document.documentElement.clientWidth,
            content: document.documentElement.scrollWidth,
            height: document.documentElement.scrollHeight,
          }));
          report.push({ engine, width, height, screen: name, ...dimensions });
          assert(dimensions.content <= dimensions.viewport + 1, `${engine} ${name}@${width}: horizontal page overflow (${dimensions.content}px)`);
          assert.deepEqual(errors, [], `${engine} ${name}@${width}: uncaught browser errors`);
          if (screenshots && (width === 390 || width === 1440)) {
            await page.screenshot({ path: path.join(screenshots, `${engine}-${width}-${name}.png`), animations: "disabled", fullPage: true });
          }
        }
      } finally {
        await context.close();
      }
    }
  } finally {
    await browser.close();
  }
  console.log(`Passed: ${report.length} ${engine} screen/viewport checks (${widths.map(([w]) => w).join(", ")})`);
  return report;
}

export async function qaSmoke(base, { prepareIndependentFixture = async () => {} } = {}) {
  const origin = localOrigin(base);
  // These are guest requests to the app’s normal user-facing API, never probes at a shared site.
  const freshRoom = "00000000-0000-4000-8000-000000000004";
  for (const pathname of ["/api/class", `/api/rooms/${freshRoom}/class`]) {
    const response = await fetch(origin + pathname, { redirect: "manual" });
    assert.equal(response.status, 401, `${pathname}: guest access remains denied`);
    const directives = response.headers.get("cache-control")?.split(",").map(s => s.trim().toLowerCase()) ?? [];
    assert(directives.includes("private") && directives.includes("no-store"), `${pathname}: private responses cannot be cached`);
  }
  console.log("Passed: guest privacy/cache headers for legacy class and rooms");
  if (process.argv.includes("--browser")) {
    const screenshots = process.env.SANTA_SCREENSHOTS;
    const layouts = await responsiveSmoke(origin, { screenshots });
    const browser = await chromium.launch({ executablePath: process.env.SANTA_CHROMIUM });
    try {
      const capture = screenshots ? async (page, name) => {
        assert.match(name, /^[a-z0-9-]+$/i);
        await page.screenshot({ path: path.join(screenshots, name + ".png"), animations: "disabled", fullPage: true });
      } : undefined;
      const { productBrowser } = await import("./product-browser.mjs");
      await prepareIndependentFixture();
      await productBrowser(origin, browser, { checkRoom: true, capture });
      const { exchangeBrowser } = await import("./exchange-browser.mjs");
      await prepareIndependentFixture();
      await exchangeBrowser(origin, browser, capture);
      const { giftBrowser } = await import("./gift-browser.mjs");
      await prepareIndependentFixture();
      await giftBrowser(origin, browser);
    } finally {
      await browser.close();
    }
    return layouts;
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const report = await responsiveSmoke(process.env.SANTA_QA_ORIGIN ?? "http://127.0.0.1:3387", {
    engine: process.env.SANTA_QA_ENGINE,
    screenshots: process.env.SANTA_SCREENSHOTS,
  });
  console.log(JSON.stringify(report));
}
