"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useRef, useState } from "react";
import type { Classmate, RoomSummary } from "../../contracts";
import type { ChatView, ExchangeSide, ExchangeView, GiftView } from "../../exchange-contracts";
import { useProductLocale } from "../locale";
import { api, RequestError } from "../request";
import { motionOn } from "../scene";

const StoryCard = dynamic(() => import("./story-card").then(mod => mod.StoryCard));

const dictionary = {
  ru: {
    title: "Обмен подарками", outgoing: "Твой подарок", incoming: "Подарок для тебя",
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
    title: "Сыйлық алмасу", outgoing: "Сен беретін сыйлық", incoming: "Саған арналған сыйлық",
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
    title: "Gift exchange", outgoing: "Your gift", incoming: "Gift for you",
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
    if (error.status === 409) return "changed";
  }
  return "failed";
}

function Chat({ path, side, t }: { path: string; side: ExchangeSide; t: Copy }) {
  const [history, setHistory] = useState<ChatView>();
  const [page, setPage] = useState(0);
  const [body, setBody] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<keyof Copy>();
  const key = useRef<string | null>(null);
  const sequence = useRef(0);
  const thread = path + "/chat/" + side;
  const load = useCallback(async () => {
    const sequenceId = ++sequence.current;
    try {
      const response = await api<ChatView>(thread + "?page=" + page);
      if (sequenceId === sequence.current) setHistory(response);
    } catch (e) {
      if (sequenceId === sequence.current) { setError(reason(e)); setHistory(undefined); }
    }
  }, [thread, page]);
  useEffect(() => {
    void load();
    const interval = window.setInterval(() => {
      if (!page && document.visibilityState === "visible") void load();
    }, 12_000);
    return () => { ++sequence.current; window.clearInterval(interval); };
  }, [load, page]);
  const end = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!page && end.current) end.current.scrollTop = end.current.scrollHeight;
  }, [history?.messages.length, page]);
  return <section aria-label={side === "santa" ? t.mySanta : t.myRecipient}>
    <p className="hint">{t.private}</p>
    <div className="messages" ref={end} role="log" style={{ maxHeight: "18rem", overflowY: "auto" }}>
      {!history ? <small>{error ? "" : t.loading}</small> : !history.messages.length ? <p className="blank">{t.blank}</p> :
        history.messages.map((message, i) => <div className={message.mine ? "note mine" : "note"} key={i}>
          <small>{message.mine ? t.mine : t[side]}</small><p>{message.body}</p>
        </div>)}
    </div>
    <div className="room-actions">
      {history?.older && <button type="button" onClick={() => setPage(page + 1)}>{t.earlier}</button>}
      {!!page && <button type="button" onClick={() => setPage(page - 1)}>{t.later}</button>}
      <button type="button" className="quiet" onClick={() => { setError(undefined); void load(); }}>{t.refresh}</button>
    </div>
    <form onSubmit={async event => {
      event.preventDefault();
      if (sending || !body.trim()) return;
      setSending(true); setError(undefined);
      try {
        await api(thread, "POST", { body }, key.current ??= crypto.randomUUID());
        key.current = null;
        setBody("");
        if (page) setPage(0); else await load();
      } catch (e) { setError(reason(e)); }
      finally { setSending(false); }
    }}>
      <label>{t.message}<textarea maxLength={500} rows={2} required value={body} disabled={sending}
        onChange={event => { key.current = null; setBody(event.target.value); }} /></label>
      {error && <p role="alert" className="error">{t[error]}</p>}
      <div className="composer-foot"><small>{body.length}/500</small>
        <button className="primary" disabled={sending || !body.trim()}>{t.send}</button>
      </div>
    </form>
  </section>;
}

// Only a bounded JPEG preview leaves the device; the server decodes and re-encodes it again.
async function preview(file: File) {
  if (file.size > 8 * 1024 * 1024 || !["image/jpeg", "image/webp", "image/png"].includes(file.type)) throw Error();
  const source = await createImageBitmap(file);
  try {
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
  } finally { source.close(); }
}

type Save = (target: string, payload: object) => Promise<boolean>;
function Thanks({ t, gift, save, busy }: { t: Copy; gift: GiftView; save: Save; busy: boolean }) {
  const [text, setText] = useState(gift.thanks ?? "");
  const [image, setImage] = useState<string | null>();
  const [encoding, setEncoding] = useState(false);
  const [error, setError] = useState(false);
  const [open, setOpen] = useState(false);
  const hasPhoto = image === undefined ? gift.hasPhoto : !!image;
  const edit = !!gift.thanks || gift.hasPhoto;
  return <details open={open} onToggle={event => setOpen(event.currentTarget.open)} className="room-management">
    <summary>{edit ? t.change : t.addThanks}</summary>
    <form onSubmit={async event => {
      event.preventDefault();
      if (busy || encoding || (!text.trim() && !hasPhoto)) return;
      if (await save("thanks", { text, photo: image })) { setOpen(false); setImage(undefined); }
    }}>
      <p className="hint">{t.forPair}</p>
      <label>{t.note}<textarea value={text} rows={3} maxLength={500} disabled={busy}
        onChange={event => setText(event.target.value)} /></label>
      <label>{t.photo}<input key={String(open) + String(image === null)} type="file" disabled={encoding || busy}
        accept="image/jpeg,image/png,image/webp" onChange={async event => {
          const file = event.target.files?.[0];
          if (!file) return;
          setEncoding(true); setError(false);
          try { setImage(await preview(file)); } catch { setError(true); }
          finally { setEncoding(false); }
        }} /></label>
      {image && <img src={image} alt={t.photo} style={{ maxWidth: "100%", maxHeight: "12rem" }} />}
      {error && <p className="error" role="alert">{t.badPhoto}</p>}
      <div className="room-actions">
        <button className="primary" disabled={busy || encoding || (!text.trim() && !hasPhoto)}>{t.addThanks}</button>
        {hasPhoto && <button type="button" disabled={busy || encoding} onClick={() => setImage(null)}>{t.clear}</button>}
      </div>
    </form>
  </details>;
}

function Reveal({ view, t }: { view: NonNullable<ExchangeView["reveal"]>; t: Copy }) {
  const card = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!motionOn() || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const animation = card.current?.animate?.([
      { opacity: .4, transform: "translateY(.7rem) rotate(-1deg)" },
      { opacity: 1, transform: "translateY(0) rotate(0)" },
    ], { duration: 430, easing: "cubic-bezier(.23,1,.32,1)" });
    return () => animation?.cancel();
  }, []);
  return <>
    <section className="sheet recipient" ref={card} aria-label={t.yourSanta}>
      <p className="recipient-name">{t.yourSanta} <strong>{view.story.santa.displayName}</strong></p>
      <p className="meta">{t[view.story.guess]}</p>
    </section>
    <details className="room-management" open>
      <summary>{t.reveal}</summary>
      <ol>{view.chain.map((edge, index) => <li key={index}>{edge.from} → <strong>{edge.to}</strong></li>)}</ol>
    </details>
    <StoryCard data={view.story} />
  </>;
}

export function ExchangePanel({ room, me, members }: {
  room: RoomSummary; me: { id: string; name: string }; members: Classmate[];
}) {
  const { locale } = useProductLocale();
  const t = dictionary[locale];
  const path = "rooms/" + room.id + "/exchange";
  const [view, setView] = useState<ExchangeView>();
  const [chat, setChat] = useState<ExchangeSide>();
  const [guess, setGuess] = useState<string>();
  const [confirm, setConfirm] = useState(false);
  const [busy, setBusy] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<keyof Copy>();
  const [photoVersion, setPhotoVersion] = useState(0);
  const latest = useRef(0);
  const load = useCallback(async () => {
    const id = ++latest.current;
    const response = await api<ExchangeView>(path);
    if (latest.current === id) { setView(response); setError(undefined); }
  }, [path]);
  useEffect(() => {
    void load().catch(e => { setError(reason(e)); setView(undefined); });
    return () => { ++latest.current; };
  }, [load, room.revealed]);
  const save: Save = async (target, payload) => {
    if (busy) return false;
    setBusy(true); setSaved(false); setError(undefined);
    try {
      if (target) await api(path + "/" + target, target === "reveal" ? "POST" : "PUT", payload);
      await load();
      setSaved(!!target);
      if (target === "thanks" || !target) setPhotoVersion(v => v + 1);
      return true;
    } catch (e) {
      const issue = reason(e);
      setError(issue);
      if (issue === "denied") setView(undefined);
      return false;
    } finally { setBusy(false); }
  };
  return <section className="composer" aria-label={t.title} style={{ marginBlock: "1rem", overflowWrap: "anywhere" }}>
    <div className="room-actions" style={{ marginTop: 0, justifyContent: "space-between" }}>
      <strong style={{ color: "var(--amber)" }}>{t.title}</strong>
      <button type="button" className="quiet" disabled={busy} onClick={() => void save("", {})}>{t.refresh}</button>
    </div>
    {error ? <p className="error" role="alert">{t[error]}</p> :
      (!view || busy || saved) && <small role="status" data-kind={view && !busy ? "ok" : undefined}>
        {view && !busy ? t.saved : t.loading}
      </small>}
    {view && <>
      {view.reveal && <Reveal view={view.reveal} t={t} />}
      {(["recipient","santa"] as const).map(side => {
        const gift = view[side];
        const giving = side === "recipient";
        const next = giving ? gift.status === "pending" ? "bought" : gift.status === "bought" ? "shipped" : null :
          gift.status !== "received" ? "received" : null;
        return <div key={side} style={{ borderTop: "1px dashed var(--rule-hi)", paddingBlock: ".7rem" }}>
          <strong>{giving ? t.outgoing : t.incoming}</strong> · {t[gift.status]}
          <div className="room-actions">
            {next && <button type="button" disabled={busy} className={next === "shipped" ? "" : "primary"}
              onClick={() => void save("status", { status: next })}>
              {next === "bought" ? t.buy : next === "shipped" ? t.ship : t.receive}
            </button>}
            <button type="button" aria-expanded={chat === side} onClick={() => setChat(chat === side ? undefined : side)}>
              {giving ? t.myRecipient : t.mySanta}
            </button>
          </div>
          {chat === side && <Chat key={side} path={path} side={side} t={t} />}
          {gift.thanks && <p className="note">{t.thanks}: {gift.thanks}</p>}
          {gift.hasPhoto && <img loading="lazy" alt={t.photo} src={`/api/${path}/photo/${side}?v=${photoVersion}`}
            style={{ maxWidth: "100%", maxHeight: "14rem" }} />}
          {!giving && gift.status === "received" && <Thanks t={t} gift={gift} save={save} busy={busy} />}
        </div>;
      })}
      {view.totals && <p className="hint">{t.group}: {view.totals.total} · {t.bought}: {view.totals.bought} · {t.shipped}: {view.totals.shipped} · {t.received}: {view.totals.received}</p>}
      {!view.reveal && <>
        {room.exchangeDate && <form className="room-form" onSubmit={async event => {
          event.preventDefault();
          if (guess && await save("guess", { guessedId: guess })) setGuess(undefined);
        }}>
          <strong>{t.guess}</strong>
          <label>{t.choose}
            <select required value={guess ?? view.guessedId ?? ""} onChange={event => setGuess(event.target.value)} disabled={busy}>
              <option value="" disabled>…</option>
              {members.filter(p => p.id !== me.id).map(person => <option key={person.id} value={person.id}>{person.name}</option>)}
            </select>
          </label>
          <button type="submit" disabled={busy || !guess || guess === view.guessedId}>{t.save}</button>
          <p className="hint" style={{ marginTop: ".55rem" }}>{t.secret}</p>
        </form>}
        <p className="hint">{!room.exchangeDate ? t.noDate : view.ready ? (room.host ? "" : t.waiting) :
          t.when + " " + new Intl.DateTimeFormat(locale, { dateStyle: "long", timeZone: "UTC" }).format(new Date(room.exchangeDate)) + " · " + view.timezone}</p>
        {view.ready && room.host && (confirm ? <div className="confirm">
          <p>{t.ask}</p><div className="room-actions">
            <button type="button" className="primary" disabled={busy} onClick={() => void save("reveal", {})}>{t.confirm}</button>
            <button type="button" disabled={busy} onClick={() => setConfirm(false)}>{t.cancel}</button>
          </div>
        </div> : <button type="button" className="primary" onClick={() => setConfirm(true)}>{t.show}</button>)}
      </>}
    </>}
  </section>;
}
