import { chromium, webkit, expect } from "@playwright/test";

const origin = process.env.VINYL_TEST_ORIGIN ?? "http://127.0.0.1:3394";
const engines = [
  ["Chromium", chromium, process.env.SANTA_CHROMIUM],
  ["WebKit", webkit, process.env.SANTA_WEBKIT],
];

for (const [name, engine, executablePath] of engines) {
  const browser = await engine.launch({ executablePath });
  try {
    const page = await browser.newPage();
    await page.goto(origin);
    await expect(page.locator("html")).toHaveAttribute("data-fx", "on");
    await page.evaluate(() => { Math.random = () => .18; });
    const next = page.getByRole("button", { name: "Следующая песня" });
    const audio = page.locator(".vinyl > audio");
    let release;
    const delayedAudio = new Promise(resolve => { release = resolve; });
    await page.route("**/music/vsevse-horror.mp3?*", async route => {
      await delayedAudio;
      await route.continue();
    });
    await audio.evaluate(player => {
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      context.createMediaElementSource(player).connect(analyser);
      analyser.connect(context.destination);
      window.vinylOutput = { context, analyser };
      document.addEventListener("pointerdown", () => { void context.resume(); }, { once: true });
    });
    for (let n = 0; n < 8; n++) await next.click();
    await expect(page.getByText("Загружаем Horror…")).toBeVisible();
    await expect(page.locator("html")).not.toHaveAttribute("data-horror", "on");
    await expect(next).toBeDisabled();
    release();
    await expect(page.locator("html")).toHaveAttribute("data-horror", "on");
    await expect(audio).toHaveAttribute("src", "/music/vsevse-horror.mp3?v=montage");
    await expect.poll(() => audio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    // WebKit includes the MP3 encoder padding in the reported media duration.
    await expect.poll(() => audio.evaluate(player => player.duration)).toBeCloseTo(5.5, 1);
    const output = await audio.evaluate(async player => {
      const { context, analyser } = window.vinylOutput;
      let peak = 0;
      const samples = new Float32Array(analyser.fftSize);
      for (let n = 0; n < 12; n++) {
        await new Promise(resolve => setTimeout(resolve, 40));
        analyser.getFloatTimeDomainData(samples);
        peak = Math.max(peak, ...samples.map(value => Math.abs(value)));
      }
      return { peak, muted: player.muted, volume: player.volume, state: context.state };
    });
    if (output.peak < .001 || output.muted || output.volume <= 0 || output.state !== "running") {
      throw Error(name + ": decoded audio is silent " + JSON.stringify(output));
    }
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).toHaveAttribute("data-horror", "on");
    await expect(page.locator("html")).not.toHaveAttribute("data-horror", "on", { timeout: 12_000 });
    await expect(next).toBeEnabled();
    await page.close();

    const failed = await browser.newPage();
    await failed.goto(origin);
    await expect(failed.locator("html")).toHaveAttribute("data-fx", "on");
    await failed.evaluate(() => { Math.random = () => .18; });
    let reject = true;
    await failed.route("**/music/vsevse-horror.mp3?*", async route => {
      if (reject) await route.abort();
      else await route.continue();
    });
    const skip = failed.getByRole("button", { name: "Следующая песня" });
    for (let n = 0; n < 8; n++) await skip.click();
    await expect(failed.getByText("Не удалось включить Horror.")).toBeVisible();
    await expect(failed.locator("html")).not.toHaveAttribute("data-horror", "on");
    reject = false;
    await failed.getByRole("button", { name: "Повторить звук" }).click();
    await expect(failed.locator("html")).toHaveAttribute("data-horror", "on");
    await expect.poll(() => failed.locator("audio").evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await failed.close();
    const automatic = await browser.newPage();
    await automatic.goto(origin);
    await expect(automatic.locator("html")).toHaveAttribute("data-fx", "on");
    await automatic.getByRole("button", { name: "Музыка", exact: true }).click();
    const automaticAudio = automatic.locator(".vinyl > audio");
    await expect.poll(() => automaticAudio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await automaticAudio.evaluate(player => { player.currentTime = 2; });
    await automatic.evaluate(() => { Math.random = () => .069; });
    await automatic.locator("main h1").click();
    await expect(automatic.locator("html")).toHaveAttribute("data-horror", "on");
    await expect.poll(() => automaticAudio.evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await expect(automatic.locator("html")).not.toHaveAttribute("data-horror", "on", { timeout: 12_000 });
    await expect(automaticAudio).toHaveAttribute("src", "/music/jingle-bells.mp3?v=trim");
    await expect.poll(() => automaticAudio.evaluate(player => player.currentTime)).toBeGreaterThanOrEqual(2);
    await automatic.close();

    const noSurprise = await browser.newPage();
    await noSurprise.goto(origin);
    await expect(noSurprise.locator("html")).toHaveAttribute("data-fx", "on");
    await noSurprise.evaluate(() => { Math.random = () => .07; });
    await noSurprise.locator("main h1").click();
    await expect(noSurprise.locator("html")).not.toHaveAttribute("data-horror", "on");
    await noSurprise.evaluate(() => { Math.random = () => 0; });
    await noSurprise.locator("main h1").click();
    await expect(noSurprise.locator("audio")).toHaveAttribute("src", "/music/jingle-bells.mp3?v=trim");
    await expect(noSurprise.getByRole("button", { name: "Тест пасхалки" })).toHaveCount(0);
    await noSurprise.close();

    const preview = await browser.newPage({ viewport: { width: 390, height: 844 } });
    await preview.route("**/api/class", route => route.fulfill({
      json: { me: { id: "tester", name: "Тестер" }, members: [], canPreviewHorror: true },
    }));
    await preview.addInitScript(() => { Math.random = () => .99; });
    await preview.goto(origin);
    const test = preview.getByRole("button", { name: "Тест пасхалки" });
    const root = preview.locator("html");
    const scene = preview.locator(".horror-scene");
    await root.evaluate(node => {
      let start;
      new MutationObserver(() => {
        if (node.dataset.horror === "on") start = performance.now();
        else if (start !== undefined) window.horrorElapsed = performance.now() - start;
      }).observe(node, { attributeFilter: ["data-horror"] });
    });
    await test.click();
    await expect(root).toHaveAttribute("data-horror", "on");
    await expect(test).toBeDisabled();
    await expect(scene.locator(".horror-frame")).toHaveCount(4);
    await expect(scene).toHaveText("");
    await expect(scene.locator(".horror-impact")).toHaveCSS("animation-duration", "5.5s");
    const opacity = selector => scene.locator(selector).evaluate(frame => Number(getComputedStyle(frame).opacity));
    await expect.poll(() => opacity(".horror-forest")).toBeGreaterThan(.4);
    await expect.poll(() => opacity(".horror-masks")).toBeGreaterThan(.4);
    await expect.poll(() => opacity(".horror-figure")).toBeGreaterThan(.4);
    await expect.poll(() => preview.locator("audio").evaluate(player => player.currentTime)).toBeGreaterThan(0);
    await expect(root).not.toHaveAttribute("data-horror", "on", { timeout: 12_000 });
    const elapsed = await preview.evaluate(() => window.horrorElapsed);
    expect(elapsed).toBeGreaterThanOrEqual(5400);
    expect(elapsed).toBeLessThan(5900);
    await test.click();
    await expect(root).toHaveAttribute("data-horror", "on");
    await preview.goto(origin + "/rooms");
    await expect(test).toHaveCount(0);
    await preview.close();
    console.log(name + ": loading, sound, retry, automatic and repeatable manual triggers, playback restoration passed");
  } finally {
    await browser.close();
  }
}
