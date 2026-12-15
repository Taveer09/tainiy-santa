"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useId, useRef, useState } from "react";
import type { Classmate, RoomSummary } from "../../contracts";
import type { ChatView, ExchangeSide, ExchangeView, GiftView } from "../../exchange-contracts";
import { useProductLocale } from "../locale";
import { api, RequestError } from "../request";
import { postalFlight, signalPostalCue } from "../postal-motion";
import styles from "./ceremony.module.css";
import { RevealTheatre } from "./reveal-theatre";

const StoryCard = dynamic(() => import("./story-card").then(mod => mod.StoryCard));

const dictionary = {
  ru: {
    chats: "Здесь два личных чата по жеребьёвке. Анонимная почта отдельно: из любого конверта можно задать вопрос его автору.",
    toRecipient: "Спроси о вкусах, не называя себя.", toSanta: "Подскажи своему Санте, что тебе нравится.",
    askRecipient: "Например: «Есть любимый цвет?»", askSanta: "Например: «Мне нравятся настольные игры»",
    sending: "Отправляем…", sent: "Отправлено", unsent: "Не удалось подтвердить отправку. Текст остался здесь, можно повторить.",
    refreshFail: "Не удалось обновить чат. Нажми «Обновить».", savedRefresh: "Изменение принято, но новые данные не загрузились. Обнови обмен.",
    preparing: "Уменьшаем фото…", photoHint: "Добавь записку или фото. JPEG, PNG или WebP до 8 МБ.",
    readyPhoto: "Фото готово к отправке", photoError: "Фото не загрузилось. Обнови обмен, чтобы попробовать снова.",
    receivedHint: "Отметь получение, когда подарок будет у тебя. Тогда можно будет сказать спасибо.",
    sentHint: "Теперь получатель отмечает вручение.", thanksOk: "Благодарность отправлена",
    statusOk: "Статус обновлён", guessed: "Твоя догадка", pick: "Выбери участника",
    saving: "Сохраняем…", revealHint: "Когда обмен завершится, раскрой пары. Каждый увидит свой результат.",
    outstanding: "Ещё не все отметили получение. Можно подождать или раскрыть пары сейчас.",
    closing: "Раскрываем пары…", offline: "Нет сети. Подключись к интернету и повтори.",
    closedGuess: "Пары уже раскрыты. Обнови обмен, чтобы увидеть результат.",
    title: "Обмен подарками", outgoing: "Кому даришь", incoming: "Подарок для тебя",
    pending: "Ещё не готов", bought: "Куплен", shipped: "Отправлен", received: "Получен",
    buy: "Подарок куплен", ship: "Отметить отправку", receive: "Я получил подарок",
    mySanta: "Чат с Сантой", myRecipient: "Чат с получателем", recipient: "Получатель", santa: "Санта",
    mine: "Ты", private: "Сообщения увидит только собеседник. Не подписывайся, если хочешь сохранить секрет.",
    blank: "Писем пока нет.", earlier: "Раньше", later: "Позже", send: "Отправить", message: "Сообщение",
    guess: "Угадай Санту", choose: "Кто тебе дарит?", save: "Сохранить догадку",
    secret: "Только ты видишь догадку. Ответ узнаешь при раскрытии.",
    show: "Раскрыть пары", reveal: "Кто кому дарил", confirm: "Да, раскрыть", cancel: "Отмена",
    ask: "Все участники увидят, кто кому дарил. Отменить раскрытие нельзя.",
    when: "Раскрытие доступно организатору с", waiting: "Ждём, когда организатор раскроет пары.",
    noDate: "В этой комнате нет даты обмена. Раскрытие недоступно.",
    right: "Верно! Ты угадал Санту.", wrong: "В этот раз догадка не совпала.", none: "Ты не оставил догадку.",
    yourSanta: "Твой Тайный Санта", group: "Всего подарков", thanks: "Благодарность",
    note: "Записка Санте", photo: "Фото подарка", clear: "Убрать фото", addThanks: "Поблагодарить Санту",
    change: "Изменить благодарность", forPair: "Записку и фото увидит только твой Санта.",
    badPhoto: "Выбери JPEG, PNG или WebP до 8 МБ. Если фото не открывается, попробуй другое.",
    refresh: "Обновить", saved: "Сохранено", loading: "Открываем…",
    slow: "Слишком много запросов. Попробуй чуть позже.", denied: "Обмен недоступен. Проверь вход в комнату.",
    failed: "Не удалось обновить данные. Попробуй ещё раз.", changed: "Состояние изменилось. Обнови обмен.",
  },
  kk: {
    chats: "Мұнда жеребе бойынша екі жеке чат бар. Анонимді пошта бөлек: кез келген конвертті ашып, авторына сұрақ қоя аласың.",
    toRecipient: "Атыңды атамай, талғамын сұра.", toSanta: "Сантаңа не ұнайтынын айтып бер.",
    askRecipient: "Мысалы: «Қай түсті жақсы көресің?»", askSanta: "Мысалы: «Үстел ойындарын ұнатамын»",
    sending: "Жіберілуде…", sent: "Хабар жіберілді", unsent: "Хабар жіберілгені расталмады. Мәтін осында, қайталап көр.",
    refreshFail: "Чат жаңармады. «Жаңарту» түймесін бас.", savedRefresh: "Өзгеріс қабылданды, бірақ жаңа дерек жүктелмеді. Ақпаратты жаңарт.",
    preparing: "Сурет кішірейтілуде…", photoHint: "Хат жаз немесе сурет қос. JPEG, PNG немесе WebP, 8 МБ-қа дейін.",
    readyPhoto: "Сурет жіберуге дайын", photoError: "Сурет жүктелмеді. Қайталау үшін ақпаратты жаңарт.",
    receivedHint: "Сыйлықты қолыңа алған соң белгіле. Содан кейін алғыс айта аласың.",
    sentHint: "Енді алушы сыйлықты алғанын белгілейді.", thanksOk: "Алғыс жіберілді",
    statusOk: "Күй жаңартылды", guessed: "Сенің болжамың", pick: "Қатысушыны таңда",
    saving: "Сақталуда…", revealHint: "Сыйлық алмасып болғанда, жұптарды көрсет. Әркім өз нәтижесін көреді.",
    outstanding: "Сыйлық алғанын әлі бәрі белгілеген жоқ. Күтуге де, жұптарды қазір көрсетуге де болады.",
    closing: "Жұптар көрсетілуде…", offline: "Желі жоқ. Интернетке қосылып, қайталап көр.",
    closedGuess: "Жұптар көрсетілді. Нәтижені көру үшін деректерді жаңарт.",
    title: "Сыйлық алмасу", outgoing: "Сенің алушың", incoming: "Саған арналған сыйлық",
    pending: "Әлі дайын емес", bought: "Сатып алынды", shipped: "Жіберілді", received: "Табысталды",
    buy: "Сыйлықты сатып алдым", ship: "Сыйлықты жібердім", receive: "Сыйлықты алдым",
    mySanta: "Сантамен чат", myRecipient: "Алушымен чат", recipient: "Алушы", santa: "Санта",
    mine: "Сен", private: "Хабарды тек әңгімелесушің көреді. Құпияны сақтау үшін атыңды жазба.",
    blank: "Әзірге хат жоқ.", earlier: "Алдыңғы", later: "Кейінгі", send: "Жіберу", message: "Хабарлама",
    guess: "Сантаны тап", choose: "Саған кім сыйлық береді?", save: "Болжамды сақтау",
    secret: "Болжамды тек өзің көресің. Жауабын құпия ашылғанда білесің.",
    show: "Жұптарды көрсету", reveal: "Кім кімге сыйлық берді?", confirm: "Иә, көрсету", cancel: "Бас тарту",
    ask: "Кімнің кімге сыйлық бергенін бәрі көреді. Бұл әрекетті кері қайтара алмайсың.",
    when: "Ұйымдастырушы жұптарды көрсете алатын күн:", waiting: "Ұйымдастырушы жұптарды көрсеткенше күтеміз.",
    noDate: "Бұл бөлмеде сыйлық алмасу күні таңдалмаған. Жұптарды көрсету мүмкін емес.",
    right: "Дұрыс! Сантаны таптың.", wrong: "Бұл жолы болжамың сәйкес келмеді.", none: "Сен болжам қалдырмадың.",
    yourSanta: "Сенің Құпия Сантаң", group: "Барлық сыйлық саны", thanks: "Алғыс",
    note: "Сантаға хат", photo: "Сыйлықтың суреті", clear: "Суретті өшіру", addThanks: "Сантаға алғыс айту",
    change: "Алғысты өзгерту", forPair: "Хат пен суретті тек сенің Сантаң көреді.",
    badPhoto: "8 МБ-тан аспайтын JPEG, PNG немесе WebP суретін таңда. Ашылмаса, басқа суретті көр.",
    refresh: "Жаңарту", saved: "Сақталды", loading: "Ашылуда…",
    slow: "Сұрау тым көп. Сәл кейін қайтала.", denied: "Сыйлық алмасу қолжетімсіз. Бөлмеге кіргеніңді тексер.",
    failed: "Деректерді жаңарту мүмкін болмады. Қайталап көр.", changed: "Ақпарат өзгерді. Деректерді жаңарт.",
  },
  en: {
    chats: "These two private chats follow the draw. Anonymous mail is separate: open any envelope to ask its author a question.",
    toRecipient: "Ask about their tastes without signing your name.", toSanta: "Tell your Santa what you like.",
    askRecipient: "For example: “What’s your favourite colour?”", askSanta: "For example: “I love board games”",
    sending: "Sending…", sent: "Sent", unsent: "Delivery not confirmed. Your draft is here, so you can retry.",
    refreshFail: "Couldn’t update the chat. Tap Refresh.", savedRefresh: "Change accepted, but new data didn’t load. Refresh the exchange.",
    preparing: "Resizing photo…", photoHint: "Add a note or photo. JPEG, PNG or WebP up to 8 MB.",
    readyPhoto: "Photo ready to send", photoError: "Photo unavailable. Refresh the exchange to try again.",
    receivedHint: "Confirm only once you have the gift. You can then send a thank-you.",
    sentHint: "The recipient confirms when the gift arrives.", thanksOk: "Thank-you sent",
    statusOk: "Status updated", guessed: "Your guess", pick: "Choose a participant",
    saving: "Saving…", revealHint: "Once gifts are exchanged, reveal the matches. Everyone sees their own result.",
    outstanding: "Not everyone has confirmed receipt. You can wait or reveal matches now.",
    closing: "Revealing matches…", offline: "You’re offline. Reconnect and try again.",
    closedGuess: "Matches have been revealed. Refresh the exchange to see your result.",
    title: "Gift exchange", outgoing: "You’re giving to", incoming: "Gift for you",
    pending: "Not ready", bought: "Purchased", shipped: "Sent", received: "Received",
    buy: "Mark as purchased", ship: "Mark as sent", receive: "I received my gift",
    mySanta: "Chat with Santa", myRecipient: "Chat with recipient", recipient: "Recipient", santa: "Santa",
    mine: "You", private: "Only your match can read these messages. Leave your name out to keep the secret.",
    blank: "No messages yet.", earlier: "Older", later: "Newer", send: "Send", message: "Message",
    guess: "Guess your Santa", choose: "Who is giving you a gift?", save: "Save guess",
    secret: "Your guess is private. Find out at the reveal.",
    show: "Reveal matches", reveal: "Who gave to whom", confirm: "Yes, reveal", cancel: "Cancel",
    ask: "Everyone in the room will see all matches. You cannot undo this.",
    when: "The host can reveal matches from", waiting: "Waiting for the host to reveal the matches.",
    noDate: "No exchange date is set for this room. The reveal is unavailable.",
    right: "You guessed correctly!", wrong: "Your guess was off this time.", none: "You did not make a guess.",
    yourSanta: "Your Secret Santa", group: "Total gifts", thanks: "Thank-you",
    note: "Note to Santa", photo: "Gift photo", clear: "Remove photo", addThanks: "Thank your Santa",
    change: "Edit thank-you", forPair: "Only your Santa can see the note and photo.",
    badPhoto: "Pick a JPEG, PNG or WebP under 8 MB. If it will not open, try another photo.",
    refresh: "Refresh", saved: "Saved", loading: "Opening…",
    slow: "Too many requests. Please try again later.", denied: "Exchange unavailable. Check that you are signed in.",
    failed: "Could not refresh. Please try again.", changed: "The status changed. Refresh the exchange.",
  },
};

type Copy = typeof dictionary.ru;
function reason(error: unknown): keyof Copy {
  if (error instanceof RequestError) {
    if (error.message === "BAD_PHOTO" || error.status === 413) return "badPhoto";
    if (error.status === 429) return "slow";
    if ([401,403,404,410].includes(error.status)) return "denied";
    if (error.message === "CLOSED_GUESS") return "closedGuess";
    if (error.status === 409) return "changed";
  }
  return navigator.onLine ? "failed" : "offline";
}

// Keep each direction mounted while folded: an unsent draft (and its retry
// key) must never be discarded, put in storage, or transferred to the other person.
function Chat({ path, side, open, t }: { path: string; side: ExchangeSide; open: boolean; t: Copy }) {
  const [history, setHistory] = useState<ChatView>();
  const [page, setPage] = useState(0);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState<keyof Copy>();
  const [readError, setReadError] = useState<keyof Copy>();
  const [newDelivery, setNewDelivery] = useState(false);
  const previous = useRef<{ size: number; last?: ChatView["messages"][number] } | undefined>(undefined);
  const key = useRef<string | null>(null);
  const sequence = useRef(0);
  const thread = path + "/chat/" + side;
  const end = useRef<HTMLDivElement>(null);
  const stick = useRef(true);
  const load = useCallback(async () => {
    const sequenceId = ++sequence.current;
    try {
      const response = await api<ChatView>(thread + "?page=" + page);
      if (sequenceId !== sequence.current) return;
      const last = response.messages.at(-1);
      const before = previous.current;
      if (!page && before && last && !last.mine && (
        response.messages.length > before.size || last.body !== before.last?.body || before.last?.mine
      )) {
        setNewDelivery(true);
        signalPostalCue("receive");
      } else setNewDelivery(false);
      previous.current = { size: response.messages.length, last };
      setHistory(response);
      setReadError(undefined);
    } catch (e) {
      if (sequenceId !== sequence.current) return;
      const issue = reason(e);
      if (issue === "denied") setHistory(undefined);
      setReadError(issue === "failed" ? "refreshFail" : issue);
    }
  }, [thread, page]);
  useEffect(() => {
    if (!open) return;
    stick.current = !page;
    previous.current = undefined;
    setNewDelivery(false);
    setHistory(undefined);
    setReadError(undefined);
    void load();
    const interval = window.setInterval(() => {
      if (!page && document.visibilityState === "visible" && navigator.onLine) void load();
    }, 12_000);
    window.addEventListener("online", load);
    return () => {
      ++sequence.current;
      window.clearInterval(interval);
      window.removeEventListener("online", load);
    };
  }, [load, open, page]);
  useEffect(() => {
    if (history && end.current && stick.current) end.current.scrollTop = end.current.scrollHeight;
  }, [history]);
  if (!open) return null;
  const santa = side === "santa";
  return <section className="exchange-chat" aria-label={santa ? t.mySanta : t.myRecipient}>
    <div className={styles.postAddress}>
      <strong>{santa ? t.mySanta : t.myRecipient}</strong>
      <p className="hint">{t.private}</p>
    </div>
    <div className="messages" ref={end} role="log" tabIndex={0} aria-label={santa ? t.mySanta : t.myRecipient}
      style={{ maxHeight: "min(17rem, 35dvh)", overflowY: "auto" }}
      onScroll={event => {
        const box = event.currentTarget;
        stick.current = !page && box.scrollHeight - box.scrollTop - box.clientHeight < 32;
      }}>
      {!history ? !readError && <small aria-busy>{t.loading}</small> :
        !history.messages.length ? <p className="blank"><strong>{t.blank}</strong> {santa ? t.toSanta : t.toRecipient}</p> :
        history.messages.map((message, i) => <div className={message.mine ? "note mine" : "note"} key={i}
          data-postal-delivery={newDelivery && i === history.messages.length - 1 && !message.mine || undefined}>
          <small>{message.mine ? t.mine : t[side]}</small><p>{message.body}</p>
        </div>)}
    </div>
    {readError && <p role="alert" className="error">{t[readError]}</p>}
    <div className="room-actions">
      {history?.older && <button type="button" disabled={sending} onClick={() => setPage(page + 1)}>{t.earlier}</button>}
      {!!page && <button type="button" disabled={sending} onClick={() => setPage(page - 1)}>{t.later}</button>}
      <button type="button" className="quiet" disabled={sending || (!history && !readError)}
        onClick={() => void load()}>{t.refresh}</button>
    </div>
    <form onSubmit={async event => {
      event.preventDefault();
      if (sending || !body.trim()) return;
      const origin = event.currentTarget.querySelector("button")?.getBoundingClientRect();
      setSending(true); setError(undefined); setSent(false);
      const current = sequence.current;
      try {
        await api(thread, "POST", { body }, key.current ??= crypto.randomUUID());
        key.current = null;
        setBody("");
        setSent(true);
        signalPostalCue("send");
        if (origin) postalFlight(origin);
        stick.current = true;
        if (page) setPage(0);
        else if (current === sequence.current) await load();
      } catch (e) {
        const issue = reason(e);
        setError(issue === "failed" ? "unsent" : issue);
      } finally { setSending(false); }
    }}>
      <label>{t.message}<textarea maxLength={500} rows={2} required value={body} readOnly={sending}
        placeholder={santa ? t.askSanta : t.askRecipient}
        onKeyDown={event => {
          if (event.key === "Enter" && (event.ctrlKey || event.metaKey) && !event.nativeEvent.isComposing) {
            event.preventDefault();
            event.currentTarget.form?.requestSubmit();
          } else if (!event.repeat && !event.nativeEvent.isComposing && event.key.length === 1 && !event.ctrlKey && !event.metaKey) {
            signalPostalCue("type");
          }
        }}
        onChange={event => { key.current = null; setSent(false); setError(undefined); setBody(event.target.value); }} /></label>
      {error && <p role="alert" className="error">{t[error]}</p>}
      <div className="composer-foot">
        <small role="status" data-kind={sent ? "ok" : undefined}>{sent ? t.sent : body.length + "/500"}</small>
        <button className="primary" aria-busy={sending} disabled={sending || !body.trim() || readError === "denied"}>
          {sending ? t.sending : t.send}
        </button>
      </div>
    </form>
  </section>;
}

// Only a bounded JPEG preview leaves the device; the server decodes and re-encodes it again.
async function preview(file: File) {
  if (file.size > 8 * 1024 * 1024 || !["image/jpeg", "image/webp", "image/png"].includes(file.type)) throw Error();
  let bitmap: ImageBitmap | undefined;
  if (typeof createImageBitmap === "function") {
    try { bitmap = await createImageBitmap(file); } catch { /* Try the DOM decoder. */ }
  }
  const url = bitmap ? undefined : URL.createObjectURL(file);
  let source: ImageBitmap | HTMLImageElement;
  try {
    if (bitmap) source = bitmap;
    else {
      const img = new Image();
      img.src = url!;
      await img.decode();
      source = img;
    }
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context || !source.width || !source.height) throw Error();
    for (const bound of [640,480,320,240]) {
      const scale = Math.min(1, bound / Math.max(source.width, source.height));
      canvas.width = Math.max(1, Math.round(source.width * scale));
      canvas.height = Math.max(1, Math.round(source.height * scale));
      context.fillStyle = "#fff";
      context.fillRect(0,0,canvas.width,canvas.height);
      context.drawImage(source, 0, 0, canvas.width,canvas.height);
      const jpeg = canvas.toDataURL("image/jpeg", .78);
      if (jpeg.startsWith("data:image/jpeg;") && jpeg.length <= 42_680) return jpeg;
    }
    throw Error();
  } finally {
    bitmap?.close();
    if (url) URL.revokeObjectURL(url);
  }
}

type Save = (target: string, payload: object) => Promise<boolean>;
function Thanks({ t, gift, save, busy }: { t: Copy; gift: GiftView; save: Save; busy: boolean }) {
  const [text, setText] = useState(gift.thanks ?? "");
  const [image, setImage] = useState<string | null>();
  const [encoding, setEncoding] = useState(false);
  const [error, setError] = useState(false);
  const details = useRef<HTMLDetailsElement>(null);
  const hintId = useId();
  const hasPhoto = image === undefined ? gift.hasPhoto : !!image;
  const edit = !!gift.thanks || gift.hasPhoto;
  return <details ref={details} className="room-management">
    <summary>{edit ? t.change : t.addThanks}</summary>
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy || encoding || error || (!text.trim() && !hasPhoto)) return;
      if (await save("thanks", { text, photo: image })) { if (details.current) details.current.open = false; setImage(undefined); }
    }}>
      <p className="hint">{t.forPair}</p>
      <label>{t.note}<textarea value={text} rows={3} maxLength={500} disabled={busy}
        onChange={event => setText(event.target.value)} /></label>
      <p id={hintId} className="hint">{t.photoHint}</p>
      <label>{t.photo}<input aria-describedby={hintId} type="file" disabled={encoding || busy}
        accept="image/jpeg,image/png,image/webp" onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          event.target.value = "";
          setEncoding(true); setImage(undefined); setError(false);
          try { setImage(await preview(file)); } catch { setError(true); }
          finally { setEncoding(false); }
        }} /></label>
      <small role="status" aria-busy={encoding} data-kind={image ? "ok" : undefined}>{encoding ? t.preparing : image ? t.readyPhoto : ""}</small>
      {image && <img src={image} alt={t.photo} style={{ maxWidth: "100%", maxHeight: "12rem" }} />}
      {error && <p className="error" role="alert">{t.badPhoto}</p>}
      <div className="room-actions">
        <button className="primary" disabled={busy || encoding || error || (!text.trim() && !hasPhoto)}>{edit ? t.change : t.addThanks}</button>
        {error ? <button type="button" onClick={() => setError(false)}>{t.cancel}</button> :
          hasPhoto && <button type="button" disabled={busy || encoding} onClick={() => setImage(null)}>{t.clear}</button>}
      </div>
    </form>
  </details>;
}

/** Pixel postage, drawn here so no image or font fetch can hold up a reveal. */
function Envelope({ opened = false }: { opened?: boolean }) {
  return <svg className={styles.envelope} viewBox="0 0 86 58" shapeRendering="crispEdges" aria-hidden="true">
    <path fill="#613936" d="M15 21h56v34H15z" />
    {opened && <>
      <path fill="#d29b5a" d="M15 21L43 3l28 18v25H15z" />
      <path fill="#955444" d="M15 21h56v28H15z" />
      <g className={styles.letter}>
        <path fill="#fff5d9" d="M21 14h44v31H21z" />
        <path fill="#427868" d="M24 16h4v2h-4zm7 0h4v2h-4zm20 0h4v2h-4zm7 0h4v2h-4z" />
        <path fill="#ca3932" d="M37 22h2v-2h4v2h2v-2h4v2h2v5h-2v2h-2v2h-2v2h-2v-2h-2v-2h-2v-2h-2z" />
      </g>
    </>}
    <path fill="#edc07a" d="M15 21l28 19 28-19v32H15z" />
    <path fill="#f7dfa1" d="M16 52l27-18 27 18z" />
    <path fill="#b37b4d" d="M16 50l18-13v2L16 52zm54 0L52 37v2l18 13z" />
    {!opened && <path fill="#fff2cc" d="M15 21h56L43 41z" />}
    <g className={opened ? styles.breakSeal : undefined}>
      <g><path fill="#a72229" d="M44 32h-7v2h-2v2h-1v8h2v2h2v2h6v-6h-2v-3h2z" />
        <path fill="#ec5140" d="M37 35h5v2h-4v5h-2v-6h1z" /></g>
      <g><path fill="#a72229" d="M44 32h5v2h2v2h1v8h-2v2h-2v2h-4v-6h-2v-3h2z" />
        <path fill="#711e28" d="M44 44h3v-2h2v-4h2v5h-2v2h-5z" /></g>
    </g>
    <g className={styles.stars} fill="#e4a03c">
      <path d="M7 23h2v5h4v2H9v5H7v-5H3v-2h4zm68-12h2v4h3v2h-3v4h-2v-4h-3v-2h3zM11 10h2v2h-2zm66 32h3v3h-3z" />
      <path fill="#519d83" d="M24 3h3v3h-3zm56 25h2v3h2v2h-2v3h-2v-3h-2v-2h2zM6 44h3v3H6z" />
    </g>
  </svg>;
}

function Parcel({ outgoing }: { outgoing: boolean }) {
  return <svg className={styles.parcel} viewBox="0 0 32 22" shapeRendering="crispEdges" aria-hidden="true">
    <g transform={outgoing ? undefined : "translate(32 0) scale(-1 1)"}>
      <path fill="currentColor" d="M2 10h14v10H2zM1 6h16v4H1zM4 2h4v1h2V2h4v4H4zM19 11h7V8h-2V6h2v1h2v2h2v2h2v2h-2v2h-2v2h-2v1h-2v-2h2v-3h-7z"/>
      <path fill="var(--field)" d="M2 10h14v1H2zM6 3h2v2H6zm4 0h2v2h-2z"/>
      <path fill="var(--red)" d="M8 5h2v15H8z" />
    </g>
  </svg>;
}

function Reveal({ view, t, fromAction }: { view: NonNullable<ExchangeView["reveal"]>; t: Copy; fromAction: boolean }) {
  const card = useRef<HTMLElement>(null);
  const { locale } = useProductLocale();
  useEffect(() => { if (fromAction) card.current?.focus(); }, [fromAction]);
  return <>
    <section className={"exchange-reveal " + styles.reveal} ref={card} tabIndex={-1} aria-label={t.yourSanta}>
      <Envelope opened />
      <div className={styles.address}>
        <p className="recipient-name">{t.yourSanta} <strong><bdi>{view.story.santa.displayName}</bdi></strong></p>
        <p className="meta">{t[view.story.guess]}</p>
        <RevealTheatre view={view} locale={locale} />
      </div>
    </section>
    <details className={"room-management " + styles.postList}>
      <summary>{t.reveal}</summary>
      <ol>{view.chain.map((edge, index) => <li key={index}>
        <bdi>{edge.from}</bdi> → <strong><bdi>{edge.to}</bdi></strong>
      </li>)}</ol>
    </details>
    <StoryCard data={view.story} />
  </>;
}

function GiftPhoto({ url, t }: { url: string; t: Copy }) {
  const [failed, setFailed] = useState(false);
  return failed ? <p role="alert" className="error">{t.photoError}</p> :
    <img loading="lazy" alt={t.photo} src={url} onError={() => setFailed(true)}
      style={{ maxWidth: "100%", maxHeight: "14rem" }} />;
}

export function ExchangePanel({ room, me, members, onViewChange }: {
  room: RoomSummary; me: { id: string; name: string }; members: Classmate[];
  onViewChange?: (value: ExchangeView | undefined) => void;
}) {
  const { locale } = useProductLocale();
  const t = dictionary[locale];
  const path = "rooms/" + room.id + "/exchange";
  const [view, setView] = useState<ExchangeView>();
  const [chat, setChat] = useState<ExchangeSide>();
  const [guess, setGuess] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [pending, setPending] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [error, setError] = useState<keyof Copy>();
  const [photoVersion, setPhotoVersion] = useState(0);
  const latest = useRef(0);
  const revealButton = useRef<HTMLButtonElement>(null);
  const cancelButton = useRef<HTMLButtonElement>(null);
  const busy = pending !== undefined;
  const needsRefresh = error === "savedRefresh" || error === "closedGuess";
  const frozen = busy || needsRefresh;
  const cancelReveal = () => {
    if (busy) return;
    setConfirm(false);
    requestAnimationFrame(() => revealButton.current?.focus());
  };
  useEffect(() => { if (confirm) cancelButton.current?.focus(); }, [confirm]);
  useEffect(() => onViewChange?.(view), [view, onViewChange]);

  // The same private projection drives this panel and the room dashboard.
  // Never imply a failed read rolled back an already accepted mutation.
  const save: Save = useCallback(async (target: string, payload: object) => {
    const id = ++latest.current;
    setPending(target); setSaved(undefined); setError(undefined);
    let accepted = false;
    try {
      if (target) {
        await api(path + "/" + target, target === "reveal" ? "POST" : "PUT", payload);
        accepted = true;
      }
      const response = await api<ExchangeView>(path);
      if (id !== latest.current) return false;
      setView(response);
      setSaved(target);
      if (target === "thanks" || !target) setPhotoVersion(v => v + 1);
      return true;
    } catch (e) {
      if (id !== latest.current) return false;
      const issue = reason(e);
      setError(accepted && issue !== "denied" ? "savedRefresh" : issue);
      if (issue === "denied") setView(undefined);
      return accepted;
    } finally {
      if (id === latest.current) setPending(undefined);
    }
  }, [path]);
  useEffect(() => {
    void save("", {});
    return () => { ++latest.current; };
  }, [save, room.revealed]);

  const guessName = members.find(member => member.id === view?.guessedId)?.name;
  return <section className={"composer exchange-panel " + styles.desk} aria-label={t.title} style={{ marginBlock: "1rem", overflowWrap: "anywhere" }}>
    <header className="room-actions" style={{ marginTop: 0, justifyContent: "space-between" }}>
      <h2>{t.title}</h2>
      <button type="button" className="quiet" disabled={busy} onClick={() => void save("", {})}>{t.refresh}</button>
    </header>
    {error && <p className="error" role="alert">{t[error]}</p>}
    <small role="status" aria-busy={busy} data-kind={saved === "thanks" || saved === "status" ? "ok" : undefined}>
      {busy ? pending === "reveal" ? t.closing : pending ? t.saving : t.loading :
        saved === "thanks" ? t.thanksOk : saved === "status" ? t.statusOk : ""}
    </small>
    {view && <>
      {view.reveal && <Reveal view={view.reveal} t={t} fromAction={saved === "reveal"} />}
      <p className="hint">{t.chats}</p>
      <div className="exchange-lanes">
        {(["recipient","santa"] as const).map(side => {
          const gift = view[side];
          const giving = side === "recipient";
          const next = giving ? gift.status === "pending" ? "bought" : gift.status === "bought" ? "shipped" : null :
            gift.status !== "received" ? "received" : null;
          return <section key={side} className="exchange-lane" data-side={side}>
            <h3><Parcel outgoing={giving} /><span>{giving ? <>{t.outgoing}: <bdi>{room.recipient?.name}</bdi></> : t.incoming}</span></h3>
            <div className="exchange-status" data-stage={gift.status}>
              <span className="exchange-steps" aria-hidden="true">
                {["pending", "bought", "shipped", "received"].map(stage =>
                  <i key={stage} data-current={stage === gift.status} />)}
              </span>
              <span>{t[gift.status]}</span>
            </div>
            {next === "received" && <p className="hint">{t.receivedHint}</p>}
            {giving && gift.status === "shipped" && <p className="hint">{t.sentHint}</p>}
            <div className="room-actions">
              {next && <button type="button" disabled={frozen} className={giving ? "primary" : ""}
                onClick={() => void save("status", { status: next })}>
                {next === "bought" ? t.buy : next === "shipped" ? t.ship : t.receive}
              </button>}
              <button type="button" aria-expanded={chat === side} onClick={() => setChat(chat === side ? undefined : side)}>
                {giving ? t.myRecipient : t.mySanta}
              </button>
            </div>
            <Chat open={chat === side} path={path} side={side} t={t} />
            {gift.thanks && <p className="note">{t.thanks}: {gift.thanks}</p>}
            {gift.hasPhoto && <GiftPhoto key={photoVersion} url={`/api/${path}/photo/${side}?v=${photoVersion}`} t={t} />}
            {!giving && gift.status === "received" && <Thanks t={t} gift={gift} save={save} busy={frozen} />}
          </section>;
        })}
      </div>
      {view.totals && <dl className={styles.totals}>
        <div><dt>{t.group}</dt><dd>{view.totals.total}</dd></div>
        <div><dt>{t.bought}</dt><dd>{view.totals.bought}</dd></div>
        <div><dt>{t.shipped}</dt><dd>{view.totals.shipped}</dd></div>
        <div><dt>{t.received}</dt><dd>{view.totals.received}</dd></div>
      </dl>}
      {!view.reveal && <section className="exchange-finale">
        {room.exchangeDate && <form className="room-form" onSubmit={async event => {
          event.preventDefault();
          if (guess && !frozen && await save("guess", { guessedId: guess })) setGuess(undefined);
        }}>
          <strong>{t.guess}</strong>
          <p className="hint" style={{ marginTop: ".55rem" }}>{t.secret}</p>
          <label>{t.choose}
            <select required value={guess ?? view.guessedId ?? ""} onChange={event => { setGuess(event.target.value); setSaved(undefined); }} disabled={frozen}>
              <option value="" disabled>{t.pick}</option>
              {members.filter(p => p.id !== me.id).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <div className="room-actions">
            <button type="submit" disabled={frozen || !guess || guess === view.guessedId}>{t.save}</button>
            <span role="status" data-kind={guessName ? "ok" : undefined}>
              {saved === "guess" && <strong style={{ marginInlineEnd: ".5rem" }}>{t.saved}</strong>}{guessName && <small>{t.guessed}: <bdi>{guessName}</bdi></small>}
            </span>
          </div>
        </form>}
        <div className={styles.dispatch}>
          <Envelope />
          <p className="hint">{!room.exchangeDate ? t.noDate : view.ready ? (room.host ? t.revealHint : t.waiting) :
          t.when + " " + new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(room.exchangeDate)) + " · " + view.timezone}</p>
          {view.ready && room.host && (confirm ? <div className="confirm" onKeyDown={event => {
            if (event.key === "Escape") { event.stopPropagation(); cancelReveal(); }
          }}>
            <p>{t.ask}</p>
            {view.totals && view.totals.received < view.totals.total && <p>{t.outstanding}</p>}
            <div className="room-actions">
              <button type="button" className="primary" disabled={frozen} onClick={() => void save("reveal", {})}>{t.confirm}</button>
              <button type="button" ref={cancelButton} disabled={busy} onClick={cancelReveal}>{t.cancel}</button>
            </div>
          </div> : <button type="button" className="primary" ref={revealButton} disabled={frozen} onClick={() => setConfirm(true)}>{t.show}</button>)}
        </div>
      </section>}
    </>}
  </section>;
}
