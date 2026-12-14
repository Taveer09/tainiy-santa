"use client";

import { useEffect, useState } from "react";
import { api, RequestError } from "../request";

const copy = {
  ru: {
    heading: "Доступ на другом устройстве", private: "Моя одноразовая ссылка",
    help: "Сохрани её заранее. По ней можно войти без старого устройства. Никому её не отправляй.",
    replace: "Заменить ссылку", issue: "Получить личную ссылку", copy: "Скопировать", copied: "Ссылка скопирована",
    confirm: "Подтвердить вход", caution: "Только если ты сам открыл ссылку от организатора на другом устройстве.",
    code: "Код с нового устройства", approved: "Вход подтверждён. На новом устройстве открой комнату.",
    pending: "Подтверди новое устройство",
    directions: "На устройстве, где ты уже в комнате, открой «Доступ на другом устройстве» и введи этот код. Не передавай его другим.",
    time: "Код действует 10 минут. Нет старого устройства? Открой свою сохранённую личную ссылку.",
    check: "Я подтвердил вход", wait: "Вход ещё не подтверждён.", home: "К комнатам",
    expired: "Код недействителен или истёк.", later: "Попробуй позже.", savedManually: "Выдели ссылку и скопируй вручную.",
  },
  kk: {
    heading: "Басқа құрылғыдан кіру", private: "Менің бір реттік сілтемем",
    help: "Оны алдын ала сақта. Онымен ескі құрылғысыз кіруге болады. Ешкімге жіберме.",
    replace: "Сілтемені ауыстыру", issue: "Жеке сілтемені алу", copy: "Көшіру", copied: "Сілтеме көшірілді",
    confirm: "Кіруді растау", caution: "Ұйымдастырушы жіберген сілтемені басқа құрылғыда өзің ашсаң ғана раста.",
    code: "Жаңа құрылғыдағы код", approved: "Кіру расталды. Жаңа құрылғыдан бөлмені аш.",
    pending: "Жаңа құрылғыны раста",
    directions: "Бөлмеге кірген құрылғыңнан «Басқа құрылғыдан кіру» бөлімін ашып, мына кодты енгіз. Оны ешкімге берме.",
    time: "Код 10 минутқа жарамды. Ескі құрылғың жоқ па? Сақтап қойған жеке сілтемеңді аш.",
    check: "Кіруді растадым", wait: "Кіру әлі расталмады.", home: "Бөлмелерге оралу",
    expired: "Код қате немесе жарамдылық мерзімі өтіп кеткен.", later: "Кейінірек қайталап көр.", savedManually: "Сілтемені белгілеп, қолмен көшір.",
  },
  en: {
    heading: "Use another device", private: "My one-time link",
    help: "Save it now to sign in without your old device. Never send it to anyone.",
    replace: "Replace link", issue: "Get my private link", copy: "Copy", copied: "Link copied",
    confirm: "Approve sign-in", caution: "Only do this if you opened a link from the organizer on your own new device.",
    code: "Code from the new device", approved: "Approved. Open the room on your new device.",
    pending: "Confirm your new device",
    directions: "On the device where you are signed in, open “Use another device” and enter this code. Never share it.",
    time: "The code expires in 10 minutes. No old device? Use your saved private link.",
    check: "I approved the sign-in", wait: "Still waiting for confirmation.", home: "Back to rooms",
    expired: "Invalid or expired code.", later: "Try again later.", savedManually: "Select the link and copy it manually.",
  },
};
type Props = { roomId: string; locale?: keyof typeof copy };
function useCopy(locale: Props["locale"]) {
  const [language, setLanguage] = useState<keyof typeof copy>("ru");
  useEffect(() => {
    const saved = document.cookie.match(/(?:^|;\s*)santa_locale=(ru|kk|en)(?:;|$)/)?.[1];
    if (saved === "en" || saved === "kk") setLanguage(saved);
  }, []);
  return copy[locale ?? language];
}

export function PersonalRecovery({ roomId, locale, host }: Props & { host?: boolean }) {
  const t = useCopy(locale);
  const [link, setLink] = useState("");
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  const key = "santa:room-recovery:" + roomId;
  useEffect(() => {
    if (host) return;
    try {
      const token = sessionStorage.getItem(key);
      if (token && /^[\w-]{43}$/.test(token))
        setLink(location.origin + "/rooms/" + roomId + "#token=" + token);
    } catch { /* The user may request a new link even if session storage is disabled. */ }
  }, [host, key, roomId]);
  async function renew() {
    setStatus(""); setBusy(true);
    try {
      const { token } = await api<{token:string}>("rooms/" + roomId + "/me/recovery", "POST", {});
      setLink(location.origin + "/rooms/" + roomId + "#token=" + token);
      try { sessionStorage.setItem(key, token); } catch { /* The link remains visible. */ }
    } catch { setStatus(t.later); }
    finally { setBusy(false); }
  }
  if (host) return null; // Hosts already manage their own recovery links in RoomManagement.
  return <details className="composer room-management">
    <summary>{t.heading}</summary>
      <p className="hint">{t.help}</p>
      {link && <label>{t.private}<input readOnly type="text" value={link} onFocus={e => e.currentTarget.select()} /></label>}
      <div className="room-actions">
        {link && <button type="button" onClick={async () => {
          try { await navigator.clipboard.writeText(link); setStatus(t.copied); }
          catch { setStatus(t.savedManually); }
        }}>{t.copy}</button>}
        <button type="button" disabled={busy} onClick={renew}>{link ? t.replace : t.issue}</button>
      </div>
    <form onSubmit={async e => {
      e.preventDefault();
      const form = e.currentTarget;
      if (busy) return;
      setBusy(true); setStatus("");
      try {
        await api("rooms/" + roomId + "/me/confirm", "POST", { code: new FormData(form).get("code") });
        form.reset(); setStatus(t.approved);
      } catch (cause) {
        setStatus(cause instanceof RequestError && cause.status === 404 ? t.expired : t.later);
      } finally { setBusy(false); }
    }}>
      <p className="hint">{t.caution}</p>
      <label>{t.code}<input name="code" inputMode="numeric" autoComplete="off" pattern="[0-9]{8}" required maxLength={8} /></label>
      <button type="submit" disabled={busy}>{t.confirm}</button>
    </form>
    {status && <p role="status">{status}</p>}
  </details>;
}

export function PendingRecovery({ roomId, code, locale, onReady }: Props & { code:string; onReady:()=>void }) {
  const t = useCopy(locale);
  const [status, setStatus] = useState("");
  const [busy, setBusy] = useState(false);
  async function check() {
    setBusy(true); setStatus("");
    try {
      const data = await api<{recoveryPending?:boolean}>("rooms/" + roomId + "/class");
      if (data.recoveryPending) setStatus(t.wait);
      else onReady();
    } catch (cause) {
      setStatus(cause instanceof RequestError && cause.status === 401 ? t.expired : t.later);
    } finally { setBusy(false); }
  }
  return <section className="composer" aria-labelledby="device-confirmation">
    <h2 id="device-confirmation">{t.pending}</h2>
    <p>{t.directions}</p>
    <p className="code"><strong>{code}</strong></p>
    <p className="hint">{t.time}</p>
    <div className="room-actions">
      <button type="button" className="primary" onClick={check} disabled={busy}>{t.check}</button>
      <a href="/rooms">{t.home}</a>
    </div>
    {status && <p role="status">{status}</p>}
  </section>;
}
