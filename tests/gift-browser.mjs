// Run against a local, isolated development fixture without API keys or marketplace URL.
import assert from "node:assert/strict";
import { chromium, expect } from "@playwright/test";

export async function giftBrowser(origin, browser) {
  if (!/^http:\/\/127\.0\.0\.1:\d+$/.test(origin)) throw Error("Local synthetic room required");
  const capture = process.env.SANTA_GIFT_EVIDENCE || process.env.SANTA_SCREENSHOTS;
  const guest = await browser.newPage({viewport:{width:390,height:844},isMobile:true,hasTouch:true});
  const host = await browser.newPage({viewport:{width:1440,height:975}});
  const blocked=[], errors=[];
  for(const page of [guest,host]) {
    page.setDefaultTimeout(18000);
    await page.route("**/*",route=>{
      const url = new URL(route.request().url());
      if(url.origin!==origin) {blocked.push(url.origin);return route.abort();}
      return route.continue();
    });
    page.on("pageerror",error=>errors.push(error.name));
  }
  const button = (target,name)=>target.getByRole("button",{name,exact:true});
  const visible = locator=>expect(locator).toBeVisible({timeout:18000});
  async function screenshot(panel,name) {
    if (!capture) return;
    const page=panel.page(), viewport=page.viewportSize();
    await page.evaluate(()=>document.fonts.ready);
    // An extended capture of the panel only. The actual touch workflow uses a phone viewport.
    const height = await page.evaluate(()=>document.documentElement.scrollHeight+200);
    await page.setViewportSize({...viewport,height});
    await page.evaluate(async()=>{
      window.scrollTo({top:0,behavior:"instant"});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    });
    await panel.screenshot({path:capture+"/"+name+".png",animations:"disabled"});
    await page.setViewportSize(viewport);
  }
  async function fits(panel) {
    const page=panel.page(), viewport=page.viewportSize();
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:850});
      await expect.poll(()=>panel.evaluate(el=>el.scrollWidth<=el.clientWidth+1)).toBe(true);
    }
    await page.setViewportSize(viewport);
  }
  try {
    await host.goto(origin+"/rooms?mode=create");
    await host.getByLabel("Название комнаты").fill("Зимняя встреча");
    await host.getByLabel("Твоё имя").fill("Женя");
    await button(host,"Продолжить").click();
    await host.getByLabel("Бюджет").fill("5 000 ₸");
    await button(host,"Продолжить без даты").click();
    await host.getByRole("radio",{name:/^На сайте/}).check();
    await button(host,"Создать комнату").click();
    const link=host.getByLabel("Ссылка для группы");
    await expect(link).toHaveValue(/\/rooms\?code=/,{timeout:18000});
    await guest.goto(await link.inputValue());
    await guest.getByLabel("Твоё имя").fill("Саша");
    await button(guest,"Войти в комнату").tap();
    await expect(guest.locator(".envelope")).toHaveCount(2,{timeout:18000});
    await button(host,"Провести жеребьёвку").click();
    await button(host,"Да, провести").click();
    await button(host,"Открыть письмо").click();
    await button(guest,"Обновить комнату").tap();
    await button(guest,"Открыть письмо").tap();
    const work = host.getByRole("region",{name:"Мастерская подарков"});
    const mobile = guest.getByRole("region",{name:"Мастерская подарков"});
    await button(work,"Подобрать подарок").click();
    await button(mobile,"Подобрать подарок").tap();
    for(const panel of [work,mobile]) {
      await visible(panel.getByText("Подбор без ИИ"));
      await expect(panel.getByRole("listitem")).toHaveCount(4);
    }
    console.log("Gift UI: empty letters, two local sessions, four offline ideas on each.");
    await work.getByLabel("Что нравится получателю?").fill("Любит читать книги, но без кофе");
    await button(work,"Уточнить").click();
    const first=work.getByRole("listitem").first();
    await expect(first).toContainText("Мягкая обложка для книги");
    await first.getByRole("button").click();
    await expect(first).toContainText("Закладка с вышитой лентой");
    await work.getByLabel("Личный предел").fill("6000");
    await button(work,"Найти наборы в бюджете").click();
    await expect(work.getByRole("alert")).toContainText("не больше бюджета комнаты");
    await work.getByLabel("Личный предел").fill("3 500");
    await button(work,"Найти наборы в бюджете").click();
    await visible(work.getByText(/Каталог магазинов недоступен/));
    await screenshot(work,"gift-desktop-ru");
    await screenshot(mobile,"gift-mobile-ru");
    await fits(mobile);
    const mobileIdea=mobile.getByRole("listitem").first();
    await expect(mobileIdea).toContainText("Блокнот");
    await mobileIdea.getByRole("button").tap();
    await expect(mobileIdea).toContainText("Закладка");
    await button(mobile,"Найти наборы в бюджете").tap();
    await visible(mobile.getByText(/Каталог магазинов недоступен/));
    console.log("Gift UI: refinement, replacement, known budget cap, unavailable stores and personal limit.");
    for(const [code,selector,action,title,local] of [
      ["kk","Язык","Сыйлық таңдау","Сыйлық шеберханасы","ЖИ қолданылмады"],
      ["en","Тіл","Find a gift","Gift workshop","Local suggestions, no AI"],
    ]) {
      await guest.getByRole("combobox",{name:selector}).selectOption(code);
      const panel=guest.getByRole("region",{name:title});
      await button(panel,action).tap();
      await visible(panel.getByText(local));
      await fits(panel);
      await guest.setViewportSize({width:320,height:850});
      await screenshot(panel,"gift-mobile-"+code);
    }
    assert.deepEqual(blocked,[]);
    assert.deepEqual(errors,[]);
    console.log("Gift UI: localized RU, KK and EN; all three fit 320/390/768/1024/1440 px. No uncaught exceptions or off-origin browser requests.");
  } finally {
    await Promise.all([host.close(),guest.close()]);
  }
}

if (import.meta.main) {
  const browser = await chromium.launch({executablePath:process.env.SANTA_CHROMIUM});
  try {
    await giftBrowser(process.env.SANTA_GIFT_ORIGIN || "http://127.0.0.1:39461", browser);
  } finally {
    await browser.close();
  }
}
