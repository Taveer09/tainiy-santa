"use client";

import { useEffect, useReducer, useRef } from "react";
import { ProductLanguage, useProductLocale } from "../locale";
import { Garland } from "../scene";
import { DEMO_ROOMS_STAGES, demoBudget, demoGifts, demoReducer, initialDemo } from "../../product/demo";
import { LOCALE_TAG } from "../../product/locale";
import "./postal-demo.css";

const words = {
  ru: {
    dispatch: "Учебная почта", run: "Маршрут письма", trial: "Пробный конверт",
    home: "← Комнаты", title: "Демо: Тайный Санта", privacy: "Это пример с вымышленными участниками. Ничего не сохраняется в настоящих комнатах и не отправляется ИИ. После перезагрузки демо начнётся заново.",
    stages: ["Создай группу", "Пригласи участников", "Добавь желание", "Проведи жеребьёвку", "Открой конверт", "Подбери подарок", "Напиши анонимно", "Отметь покупку и получение", "Угадай Санту", "Раскрой пары", "Поблагодари"],
    group: "Название группы", defaultGroup: "Друзья", create: "Создать демогруппу", join: "Добавить демоучастника",
    wish: "Хочу в подарок", save: "Сохранить желание", draw: "Провести деможеребьёвку", to: "Ты даришь",
    open: "Посмотреть, кому дарю", budget: "Бюджет", leftover: "Останется", chose: "Выбрать",
    products: ["Какао", "Ежедневник", "Термокружка"], wishSample: "Буду рад(а) тёплому напитку или канцелярии.",
    message: "Вопрос без имени", send: "Отправить", reply: "Спасибо! Лучше всего подойдёт что-нибудь уютное.",
    buy: "Отметить покупку", bought: "Куплен", get: "Отметить получение", guess: "Сохранить догадку",
    reveal: "Раскрыть пары в демо", suspense: "Результат догадки станет известен только после раскрытия.",
    yes: "Ты угадал(а)!", no: "У тебя был другой Санта.", thanks: "Слова благодарности", finish: "Отправить благодарность",
    done: "Демо пройдено. Благодарность осталась в этом окне.", reset: "Начать заново", you: "Ты", santa: "Твой Санта",
  },
  kk: {
    dispatch: "Сынақ поштасы", run: "Хат бағыты", trial: "Сынақ конверті",
    home: "← Бөлмелер", title: "Демо: Құпия Санта", privacy: "Бұл ойдан шығарылған қатысушылармен жасалған мысал. Ештеңе шынайы бөлмелерде сақталмайды және ЖИ-ге жіберілмейді. Бетті жаңартсаңыз, демо басынан басталады.",
    stages: ["Топ құрыңыз", "Қатысушыларды шақырыңыз", "Тілегіңізді жазыңыз", "Жеребе тартыңыз", "Конвертті ашыңыз", "Сыйлық таңдаңыз", "Анонимді жазыңыз", "Сатып алу мен алуды белгілеңіз", "Сантаны табыңыз", "Жұптарды ашыңыз", "Алғыс айтыңыз"],
    group: "Топ атауы", defaultGroup: "Достар", create: "Демо тобын құру", join: "Демо қатысушыны қосу",
    wish: "Сыйлыққа қалайтыным", save: "Тілекті сақтау", draw: "Демо жеребесін тарту", to: "Кімге сыйлайсыз",
    open: "Кімге сыйлайтынымды көру", budget: "Бюджет", leftover: "Қалатыны", chose: "Таңдау",
    products: ["Какао", "Күнделік", "Термос кесе"], wishSample: "Жылы сусын немесе кеңсе заттарын алсам қуанамын.",
    message: "Аты-жөнсіз сұрақ", send: "Жіберу", reply: "Рақмет! Ыңғайлы, жылы бір зат тамаша болар еді.",
    buy: "Сатып алғанымды белгілеу", bought: "Сатып алынды", get: "Алғанымды белгілеу", guess: "Болжамды сақтау",
    reveal: "Демодағы жұптарды ашу", suspense: "Болжамның нәтижесі жұптар ашылған соң көрінеді.",
    yes: "Дұрыс таптыңыз!", no: "Сіздің Сантаныңыз басқа адам болды.", thanks: "Алғыс сөзі", finish: "Алғыс жіберу",
    done: "Демо аяқталды. Алғыс осы терезеде ғана қалды.", reset: "Қайта бастау", you: "Сіз", santa: "Сіздің Сантаныңыз",
  },
  en: {
    dispatch: "Practice Post", run: "Letter route", trial: "Sample envelope",
    home: "← Rooms", title: "Demo: Secret Santa", privacy: "This is an example with fictional participants. Nothing is stored in real rooms or sent to AI. Reloading starts the demo over.",
    stages: ["Create a group", "Invite participants", "Add a wish", "Run the draw", "Open the envelope", "Pick a gift", "Send a message anonymously", "Mark bought and received", "Guess your Santa", "Reveal the pairs", "Say thanks"],
    group: "Group name", defaultGroup: "Friends", create: "Create demo group", join: "Add a demo participant",
    wish: "What would you like?", save: "Save wish", draw: "Run demo draw", to: "You're giving to",
    open: "See my recipient", budget: "Budget", leftover: "Left", chose: "Choose",
    products: ["Cocoa", "Notebook", "Travel mug"], wishSample: "A warm drink or some stationery would be great.",
    message: "Anonymous question", send: "Send", reply: "Thanks! Something cozy would be lovely.",
    buy: "Mark as bought", bought: "Bought", get: "Mark as received", guess: "Save guess",
    reveal: "Reveal the demo pairs", suspense: "You won't see your guess result until the reveal.",
    yes: "You guessed right!", no: "Your Santa was someone else.", thanks: "Thank-you note", finish: "Send thanks",
    done: "Demo complete. Your thanks stayed in this window.", reset: "Start over", you: "You", santa: "Your Santa",
  },
};

export function DemoPlayground() {
  const { locale } = useProductLocale();
  const text = words[locale];
  const people = [text.you, "Айша", "Миша"];
  const [s, send] = useReducer(demoReducer, initialDemo);
  const title = useRef<HTMLHeadingElement>(null);
  const moved = useRef(false);
  useEffect(() => {
    if (moved.current) title.current?.focus();
    moved.current = true;
  }, [s.step]);

  function input(name: string, value: string, onSubmit: (value: string) => void, maxLength: number, multiLine = false) {
    return <form onSubmit={event => {
      event.preventDefault();
      onSubmit(String(new FormData(event.currentTarget).get("value") ?? ""));
    }}>
      <label>{name}{multiLine ? <textarea name="value" required maxLength={maxLength} /> :
        <input name="value" autoComplete="off" defaultValue={value} required maxLength={maxLength} />}</label>
      <button type="submit" className="primary">{
        maxLength === 70 ? text.create : maxLength === 120 ? text.save : s.step === 6 ? text.send : text.finish
      }</button>
    </form>;
  }
  const money = (amount: number) => new Intl.NumberFormat(LOCALE_TAG[locale], { style: "currency", currency: "KZT", maximumFractionDigits: 0 }).format(amount);

  return <main className="shell rooms-shell postal-demo">
    <div className="room-actions"><a href="/rooms">{text.home}</a><ProductLanguage /></div>
    <header className="demo-mast">
      <span className="demo-eyebrow">{text.dispatch}</span>
      <h1>{text.title}</h1>
      <p className="hint">{text.privacy}</p>
    </header>
    <Garland />
    <div className="demo-desk">
    <section className="composer room-form demo-letter" aria-labelledby="demo-stage">
      <div className="demo-cancelmark"><span>{s.group || text.trial}</span>
        <span>{s.step + 1} / {DEMO_ROOMS_STAGES.length}</span></div>
      <progress className="demo-progress" aria-label={text.run} max={DEMO_ROOMS_STAGES.length} value={s.thanks ? DEMO_ROOMS_STAGES.length : s.step} />
      {s.wish && s.step === 3 && <p className="demo-wish">{s.wish}</p>}
      <h2 id="demo-stage" ref={title} tabIndex={-1}>{text.stages[s.step]}</h2>
      {s.step === 0 && input(text.group, text.defaultGroup, value => send({ type: "create", title: value }), 70)}
      {s.step === 1 && <>
        <p>{people.slice(0, s.guests + 1).join(" · ")}</p>
        <button type="button" className="primary" onClick={() => send({ type: "addGuest" })}>{text.join}</button>
      </>}
      {s.step === 2 && input(text.wish, "", value => send({ type: "wishlist", text: value }), 120)}
      {s.step === 3 && <button type="button" className="primary" onClick={() => send({
        type: "draw", reverse: (crypto.getRandomValues(new Uint8Array(1))[0] & 1) === 1,
      })}>{text.draw}</button>}
      {s.step === 4 && <>
        <p>{text.to}: <strong>{people[s.cycle![1]]}</strong></p>
        <p>{text.wishSample}</p>
        <button type="button" className="primary" onClick={() => send({ type: "openRecipient" })}>{text.open}</button>
      </>}
      {s.step === 5 && <>
        <p>{text.budget}: <strong>{money(demoBudget)}</strong></p>
        <ul>{demoGifts.map(gift => <li key={gift.id}>
          {text.products[gift.id - 1]} · {money(gift.price)} · {text.leftover} {money(demoBudget - gift.price)}
          <button type="button" aria-label={text.chose + ": " + text.products[gift.id - 1]} onClick={() => send({ type: "selectGift", id: gift.id })}>
            {text.chose}
          </button>
        </li>)}</ul>
      </>}
      {s.step === 6 && input(text.message, "", value => send({ type: "chat", text: value, response: text.reply }), 500, true)}
      {s.step === 7 && <>
        <ul aria-label={text.message}>{s.chat.map(item => <li key={item.kind}>{item.text}</li>)}</ul>
        {s.bought ? <p role="status">{text.bought}</p> :
          <button type="button" onClick={() => send({ type: "buy" })}>{text.buy}</button>}
        <button type="button" className="primary" disabled={!s.bought} onClick={() => send({ type: "receive" })}>{text.get}</button>
      </>}
      {s.step === 8 && <form onSubmit={event => {
        event.preventDefault();
        send({ type: "guess", guest: Number(new FormData(event.currentTarget).get("guess")) });
      }}>
        <fieldset className="choice">{people.slice(1).map((name, index) => <label key={name}>
          <input type="radio" name="guess" value={index + 1} required /><span>{name}</span>
        </label>)}</fieldset>
        <button className="primary" type="submit">{text.guess}</button>
      </form>}
      {s.step === 9 && <>
        <p>{text.suspense}</p>
        <button type="button" className="primary" onClick={() => send({ type: "reveal" })}>{text.reveal}</button>
      </>}
      {s.step === 10 && s.revealed && <>
        <p>{text.santa}: <strong>{people[s.cycle![2]]}</strong> · {s.guess === s.cycle![2] ? text.yes : text.no}</p>
        <p>{s.cycle?.map(id => people[id]).concat(people[0]).join(" → ")}</p>
        {!s.thanks ? input(text.thanks, "", value => send({ type: "thanks", text: value }), 500, true) :
          <><p role="status">{text.done}</p><p>{s.thanks}</p></>}
      </>}
    </section>
    <aside className="demo-manifest" aria-label={text.run}>
      <h2>{text.run}</h2>
      <ol>{text.stages.map((stage, i) => <li key={stage} aria-current={s.step === i ? "step" : undefined}
        data-done={s.step > i || (s.step === i && Boolean(s.thanks)) || undefined}>
        <span aria-hidden="true">{s.step > i ? "✓" : String(i + 1).padStart(2, "0")}</span>{stage}
      </li>)}</ol>
    </aside>
    </div>
    {s.step > 0 && <button type="button" className="quiet" onClick={() => send({ type: "reset" })}>{text.reset}</button>}
  </main>;
}
