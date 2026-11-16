"use client";

import { useEffect, useRef, useState } from "react";
import type { Classmate, Message, Thread, Wishlist } from "../contracts";
import { api, RequestError } from "./request";

const dateLabel = (date: string) => new Intl.DateTimeFormat("ru", { day: "numeric", month: "long", timeZone: "Asia/Oral" }).format(new Date(date));
type Roster = { me: { id: string; name: string }; members: Classmate[] };
type Screen = "class" | "wishlist" | "mail";

function SnowCap({ label }: { label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const shake = useRef(false);
  useEffect(() => {
    const element = canvas.current;
    const ctx = element?.getContext("2d");
    if (!element || !ctx) return;
    const motion = window.matchMedia("(prefers-reduced-motion: reduce)");
    const piles = Array<number>(96).fill(1.5);
    type Particle = { x: number; y: number; vx: number; vy: number; radius: number; phase: number };
    let flakes: Particle[] = [], debris: Particle[] = [];
    let width = 1, frame = 0, last = 0, spawn = 0, visible = true;
    const resize = () => {
      width = Math.max(1, element.clientWidth);
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      element.width = Math.round(width * dpr); element.height = Math.round(160 * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    const observer = new ResizeObserver(resize); observer.observe(element); resize();
    const intersection = new IntersectionObserver(entries => { visible = entries[0]?.isIntersecting ?? true; last = 0; });
    intersection.observe(element);
    const draw = (time: number) => {
      frame = requestAnimationFrame(draw);
      if (!visible || document.hidden) { last = 0; return; }
      const dt = Math.min((time - (last || time)) / 1000, .04); last = time;
      if (shake.current) {
        if (!motion.matches) debris = piles.flatMap((height, i) => height > .3 ? Array.from({ length: 2 }, () => ({ x: i / (piles.length - 1) * width, y: 80 - height * Math.random(), vx: (Math.random() - .5) * 100, vy: -30 - Math.random() * 100, radius: 1 + Math.random() * 2.5, phase: 0 })) : []);
        piles.fill(0); shake.current = false;
      }
      if (!motion.matches) {
        spawn += dt * Math.min(35, width / 25);
        while (spawn >= 1) { spawn--; flakes.push({ x: Math.random() * width, y: -4, vx: (Math.random() - .5) * 12, vy: 10 + Math.random() * 15, radius: 1 + Math.random() * 1.4, phase: Math.random() * 7 }); }
        flakes = flakes.filter(f => {
          f.vy = Math.min(f.vy + 7 * dt, 32); f.x += (f.vx + Math.sin(time / 1400 + f.phase) * 7) * dt; f.y += f.vy * dt;
          const index = Math.max(0, Math.min(piles.length - 1, Math.floor(f.x / width * piles.length)));
          if (f.y + f.radius >= 80 - piles[index]) {
            for (let offset = -3; offset <= 3; offset++) { const i = index + offset; if (i >= 0 && i < piles.length) piles[i] = Math.min(14, piles[i] + .14 * Math.exp(-offset * offset / 4)); }
            return false;
          }
          return f.x > -5 && f.x < width + 5;
        });
        debris = debris.filter(f => { f.vy += 230 * dt; f.vx *= Math.exp(-.35 * dt); f.x += f.vx * dt; f.y += f.vy * dt; return f.y < 160; });
        // Snow slides gently from steep peaks into neighbouring gaps.
        for (let i = 0; i < piles.length - 1; i++) { const delta = piles[i] - piles[i + 1]; if (Math.abs(delta) > .6) { const flow = (Math.abs(delta) - .6) * Math.min(dt * 1.5, .25) * Math.sign(delta); piles[i] -= flow; piles[i + 1] += flow; } }
      }
      ctx.clearRect(0, 0, width, 160);
      ctx.fillStyle = "#f5fff9"; ctx.beginPath(); ctx.moveTo(0, 80);
      piles.forEach((height, i) => ctx.lineTo(i * width / (piles.length - 1), 80 - height));
      ctx.lineTo(width, 80); ctx.closePath(); ctx.fill();
      for (const f of [...flakes, ...debris]) { ctx.globalAlpha = .85; ctx.beginPath(); ctx.arc(f.x, f.y, f.radius, 0, Math.PI * 2); ctx.fill(); }
      ctx.globalAlpha = 1;
    };
    frame = requestAnimationFrame(draw);
    return () => { cancelAnimationFrame(frame); observer.disconnect(); intersection.disconnect(); };
  }, []);
  return <button className="snow-interaction" type="button" aria-label={`Стряхнуть снег: ${label}`} title="Нажми, чтобы стряхнуть снег" onClick={() => { shake.current = true; }}><canvas className="snow-canvas" ref={canvas} aria-hidden="true" /></button>;
}

function Countdown() {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const timer = window.setInterval(update, 1000);
    return () => window.clearInterval(timer);
  }, []);
  // December 25 at midnight in Asia/Oral (UTC+5).
  const localYear = now === null ? null : new Date(now + 5 * 60 * 60 * 1000).getUTCFullYear();
  const thisYearTarget = localYear === null ? null : Date.UTC(localYear, 11, 25) - 5 * 60 * 60 * 1000;
  const target = now === null || localYear === null || thisYearTarget === null ? null : (now < thisYearTarget ? thisYearTarget : Date.UTC(localYear + 1, 11, 25) - 5 * 60 * 60 * 1000);
  const remaining = now === null || target === null ? null : target - now;
  const seconds = remaining === null ? null : Math.floor(remaining / 1000);
  const parts = seconds === null ? null : [Math.floor(seconds / 86400), Math.floor(seconds / 3600) % 24, Math.floor(seconds / 60) % 60, seconds % 60];
  return <aside className="countdown" aria-label="До 25 декабря по времени Орала">
    <div className="countdown-heading"><span aria-hidden="true">✦</span> До 25 декабря <span aria-hidden="true">✦</span></div>
    <div className="countdown-grid">{["дней", "часов", "минут", "секунд"].map((label, index) => <div key={label}>
      <strong>{parts ? String(parts[index]).padStart(2, "0") : "—"}</strong><span>{label}</span>
    </div>)}</div>
    <p>Скоро будем дарить подарки</p>
  </aside>;
}

function Composer({ label, action, send }: { label: string; action: string; send: (body: string, key: string) => Promise<void> }) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const key = useRef<string | null>(null);
  return <form className="composer" onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setError("");
    try {
      await send(body, key.current ??= crypto.randomUUID());
      key.current = null;
      setBody("");
    } catch (cause) {
      setError((cause as Error).message);
    } finally { setBusy(false); }
  }}>
    <label>{label}<textarea required maxLength={500} value={body} disabled={busy} onChange={event => {
      key.current = null;
      setBody(event.target.value);
    }} /></label>
    {error && <p role="alert" className="error">{error}</p>}
    <button className="primary" disabled={busy || !body.trim()}>{busy ? "Отправляем…" : action}</button>
  </form>;
}

function WishlistEditor({ initial, onSave }: { initial: Wishlist; onSave: (value: Wishlist) => void }) {
  const [draft, setDraft] = useState(initial);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  return <form onSubmit={async event => {
    event.preventDefault();
    setBusy(true);
    setStatus("");
    try {
      const saved = await api<Wishlist>("me/wishlist", "PUT", draft);
      setDraft(saved);
      onSave(saved);
      setStatus("Вишлист сохранён");
    } catch (cause) { setStatus((cause as Error).message); }
    finally { setBusy(false); }
  }}>
    <fieldset disabled={busy}>
      {draft.items.map((item, index) => <div className="paper gift" key={item.id}>
        <div className="row"><strong>Идея {index + 1}</strong><button type="button" className="quiet" onClick={() => {
          setDraft({ ...draft, items: draft.items.filter(other => other.id !== item.id) });
        }}>Удалить</button></div>
        {([
          ["title", "Название", 120],
          ["url", "Ссылка", 2048],
          ["note", "Уточнение", 300],
        ] as const).map(([field, label, limit]) => <label key={field}>{label}
          <input type={field === "url" ? "url" : "text"} required={field === "title"} maxLength={limit} value={item[field] ?? ""} onChange={event => {
            const value = event.target.value;
            setDraft({ ...draft, items: draft.items.map(other => other.id === item.id ? { ...other, [field]: value } : other) });
          }} />
        </label>)}
      </div>)}
      <button type="button" disabled={draft.items.length >= 12} onClick={() => {
        setDraft({ ...draft, items: [...draft.items, { id: crypto.randomUUID(), title: "" }] });
      }}>＋ Добавить идею</button>
      <label>Что лучше не дарить<textarea maxLength={500} value={draft.avoid} onChange={event => setDraft({ ...draft, avoid: event.target.value })} /></label>
      <label className="check"><input type="checkbox" checked={draft.surprise} onChange={event => setDraft({ ...draft, surprise: event.target.checked })} /> Сюрприз тоже ок</label>
      <button className="primary">{busy ? "Сохраняем…" : "Сохранить вишлист"}</button>
      <p role="status">{status}</p>
    </fieldset>
  </form>;
}

export default function Home() {
  const [roster, setRoster] = useState<Roster | null>(null);
  const [screen, setScreen] = useState<Screen>("class");
  const [profile, setProfile] = useState<(Wishlist & Classmate) | null>(null);
  const [wishlist, setWishlist] = useState<Wishlist | null>(null);
  const [threads, setThreads] = useState<Thread[]>([]);
  const [conversation, setConversation] = useState<{ thread: Thread; messages: Message[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [initial, setInitial] = useState(true);
  const [error, setError] = useState("");
  const [guest, setGuest] = useState(false);
  const [lightsOn, setLightsOn] = useState(true);

  useEffect(() => {
    api<Roster>("class").then(setRoster).catch(cause => {
      if (cause instanceof RequestError && cause.status === 401) setGuest(true);
      else setError((cause as Error).message);
    }).finally(() => setInitial(false));
  }, []);

  async function load(task: () => Promise<void>) {
    setBusy(true);
    setError("");
    try { await task(); }
    catch (cause) {
      if (cause instanceof RequestError && cause.status === 401) { setRoster(null); setGuest(true); }
      setError((cause as Error).message);
    } finally { setBusy(false); }
  }

  async function navigate(next: Screen) {
    await load(async () => {
      if (next === "wishlist") setWishlist(await api<Wishlist>("me/wishlist"));
      if (next === "mail") setThreads(await api<Thread[]>("threads"));
      setScreen(next);
      setProfile(null);
      setConversation(null);
    });
  }

  if (initial) return <main className="welcome">
    <div className="postmark" aria-hidden="true">❄</div>
    <p className="eyebrow">Новогодняя почта НИШ</p>
    <h1>Тайный Санта</h1>
    {initial ? <p role="status">Открываем почту…</p> : <p>Для входа открой личное приглашение от организатора.</p>}
    {error && <p role="alert" className="error">{error} <button onClick={() => location.reload()}>Обновить</button></p>}
    {(guest || error) && <a href="/join">Помощь со входом</a>}
  </main>;

  const isGuest = !roster;

  return <>
    <div className={`festive-frame ${lightsOn ? "" : "lights-off"}`} aria-hidden="true">
      <div className="garland">{Array.from({ length: 24 }, (_, i) => <span key={i} />)}</div>
      
    </div>
    <header><div className="top">
      <div className="brand"><img className="brand-logo" src="/logo-9h-minimal.png" alt="9H" /><span>Тайный Санта<small>Зимняя почта 9H</small></span></div>
      {roster ? <button className="quiet" disabled={busy} onClick={() => load(async () => {
        await api("session", "DELETE");
        location.replace("/join");
      })}>Выйти · {roster.me.name}</button> : <span className="guest-label">✦ Гостевой режим</span>}
      <button className="lights-toggle" role="switch" onClick={() => setLightsOn(value => !value)} aria-checked={lightsOn} aria-label="Огоньки гирлянды"><span className="lights-label">Огоньки</span><span className="switch-track" aria-hidden="true"><span className="switch-thumb"><span className="rocker-on">I</span><span className="rocker-off">O</span></span></span></button>
    </div></header>
    <main className="shell">
      <nav aria-label="Разделы">
        {([["class", "Класс"], ["wishlist", "Мой вишлист"], ["mail", "Почта"]] as const).map(([id, label]) =>
          <button key={id} aria-current={screen === id ? "page" : undefined} disabled={busy} onClick={() => isGuest ? (setScreen(id), setProfile(null), setError("")) : navigate(id)}>{label}</button>
        )}
      </nav>
      {error && <p role="alert" className="error">{error}</p>}
      {screen === "class" && !profile && <>
        <section className="masthead snow-panel">
          <SnowCap label="главная панель" />
          <div className="hero-copy"><p className="hero-kicker">Зимняя почта класса 9H</p><h1>Хорошие вещи<br /> начинаются<br /> с желания<span className="hero-spark">✳</span></h1>
          <p>Пиши о том, о чём мечтаешь, и готовь сюрприз для кого-то из своих.</p><button className="hero-action" onClick={() => isGuest ? (setScreen("wishlist"), setError("")) : navigate("wishlist")}>Мой список желаний <span aria-hidden="true">↗</span></button></div>
          <div className="hero-caption"><span>✳</span> Нажми на снег на краю, чтобы стряхнуть его</div>
        </section>
        <div className="countdown-band"><div className="countdown-intro"><span>Скоро праздник</span><strong>До нашей встречи<br />с Тайным Сантой</strong><small>25 декабря · время Орала</small></div><Countdown /></div>
        {isGuest ? <div className="guest-card snow-panel"><SnowCap label="письмо" /><div className="guest-heading"><span className="guest-icon" aria-hidden="true">✉</span><p className="eyebrow">Почта класса</p><h2>Здесь начинаются сюрпризы.</h2></div><div className="guest-message"><div className="letter-stamp" aria-hidden="true">9H<br/><span>✳</span></div><p>Открой личную ссылку от организатора, чтобы увидеть конверты класса и добавить свои желания.</p><a href="/join">Как попасть в почту <span aria-hidden="true">↗</span></a></div></div> : <div className="envelopes">{roster.members.map(member => <button className="envelope" key={member.id} disabled={busy} onClick={() =>
          member.id === roster.me.id ? navigate("wishlist") : load(async () => setProfile(await api("class/" + member.id)))
        }>
          <span className="envelope-flap" aria-hidden="true" /><span className="seal" aria-hidden="true">✦</span>
          <strong>{member.name}{member.id === roster.me.id ? " · ты" : ""}</strong>
          <small>{member.updated ? dateLabel(member.updated) : "Пока без пожеланий"}</small>
        </button>)}</div>}
        <div className="winter-footer" aria-hidden="true"><span>✳</span><span>Пусть всё задуманное сбудется</span><span>✳</span></div>
      </>}
      {screen === "class" && profile && <section className="detail">
        <button className="quiet" onClick={() => setProfile(null)}>← Все конверты</button>
        <h1>{profile.name}</h1>
        <p>{profile.updated ? "Обновлено " + dateLabel(profile.updated) : "Вишлист пока пуст."}</p>
        {profile.items.map(item => <div className="paper gift" key={item.id}>
          <strong>{item.title}</strong>
          {item.note && <p>{item.note}</p>}
          {item.url && <a href={item.url} target="_blank" rel="noreferrer">Открыть ссылку ↗</a>}
        </div>)}
        {profile.surprise && <p>Сюрприз тоже ок.</p>}
        {profile.avoid && <div className="paper gift"><strong>Что лучше не дарить</strong><p>{profile.avoid}</p></div>}
        <p className="hint">Для получателя ты — «Анонимный Санта». У владельца базы есть технический доступ к переписке.</p>
        <Composer key={profile.id} label="Анонимный вопрос" action="Отправить вопрос" send={async (body, key) => {
          await api("threads", "POST", { recipientId: profile.id, body }, key);
          await navigate("mail");
        }} />
      </section>}
      {isGuest && screen !== "class" && <section className="detail guest-card"><div><p className="eyebrow">Почти готово</p><h2>Нужно приглашение</h2><p>Открой личную ссылку от организатора, чтобы пользоваться этим разделом.</p><a href="/join">Подробнее о приглашении →</a></div></section>}
      {screen === "wishlist" && wishlist && <section className="detail">
        <h1>Мой вишлист</h1>
        <WishlistEditor initial={wishlist} onSave={saved => {
          setWishlist(saved);
          setRoster(current => current && {
            ...current, members: current.members.map(member => member.id === current.me.id ? { ...member, updated: saved.updated ?? null } : member),
          });
        }} />
      </section>}
      {!isGuest && screen === "mail" && <section className="detail">
        {!conversation ? <>
          <div className="row"><h1>Почта</h1><button disabled={busy} onClick={() => navigate("mail")}>Обновить</button></div>
          {!threads.length && <p>Писем пока нет. Задать вопрос можно из чужого вишлиста.</p>}
          {threads.map(thread => <button className="thread paper" key={thread.id} disabled={busy} onClick={() =>
            load(async () => setConversation(await api("threads/" + thread.id)))
          }><strong>{thread.name}</strong><small>{thread.incoming ? "Входящие" : "Отправленные"}</small></button>)}
        </> : <>
          <div className="row">
            <button className="quiet" disabled={busy} onClick={() => navigate("mail")}>← К письмам</button>
            <button disabled={busy} onClick={() => load(async () => setConversation(await api("threads/" + conversation.thread.id)))}>Обновить</button>
          </div>
          <h1>{conversation.thread.name}</h1>
          <div className="messages">{conversation.messages.map(message => <div key={message.id} className={message.mine ? "paper message mine" : "paper message"}>
            <small>{message.mine ? "Ты" : conversation.thread.name}</small><p>{message.body}</p>
          </div>)}</div>
          <Composer key={conversation.thread.id} label="Сообщение" action="Отправить" send={async (body, key) => {
            const path = "threads/" + conversation.thread.id;
            await api(path + "/messages", "POST", { body }, key);
            setConversation(await api(path));
          }} />
        </>}
      </section>}
    </main>
  </>;
}
