"use client";

import { useEffect, useState } from "react";
import type { Classmate, RoomSummary } from "../../contracts";
import { DASHBOARD_COPY } from "../../product/dashboard-copy";
import { boardCopy } from "../../product/board-copy";
import type { ProductLocale } from "../../product/locale";
import { getRoomProgress, RECENT_ROOM_KEY, recentRoomPath, roomCalendarDays, type ProgressExchange, type RoomAction } from "../../product/room-dashboard";
import { ProductLanguage } from "../locale";
import styles from "./room-dashboard.module.css";

const lang = { ru: "ru-RU", kk: "kk-KZ", en: "en-GB" };
const hints = {
  invite: "hintInvite", prepare: "hintPrepare", wishlist: "hintWishlist", letter: "hintLetter",
  exchange: "hintExchange", reveal: "hintReveal", shared: "hintShared", letters: "hintLetters",
} as const;

export function RoomHomeControls({ locale, showRooms }: { locale: ProductLocale; showRooms: boolean }) {
  const [recent, setRecent] = useState<string | null>(null);
  useEffect(() => {
    if (!showRooms) return;
    const read = () => {
      try { setRecent(recentRoomPath(localStorage.getItem(RECENT_ROOM_KEY))); }
      catch { /* Private browsing or blocked storage: there is still a normal join flow. */ }
    };
    read();
    addEventListener("storage", read);
    return () => removeEventListener("storage", read);
  }, [showRooms]);
  const t = DASHBOARD_COPY[locale];
  const copy = boardCopy(locale);

  return <div data-ux-landing className={styles.landing}>
    <nav className={styles.actions + " room-links"} aria-label={t.actions}>
      {showRooms && <>
        <a className="room-link primary" href="/rooms?mode=create">{copy.createRoom}</a>
        <a className="room-link" href="/rooms">{copy.joinCode}</a>
      </>}
      <a className={"room-link" + (showRooms ? "" : " primary")} href="/demo">{copy.demo}</a>
      {showRooms && recent && <a className="room-link" href={recent}>{t.returnRoom}</a>}
    </nav>
    <div className={styles.extras}>
      <details>
        <summary>{t.guide}</summary>
        <p className="hint">{t.guideText}</p>
      </details>
      <ProductLanguage />
    </div>
  </div>;
}

function DateBadge({ locale, value, zone, now, label }: {
  locale: ProductLocale; value: string; zone: string | undefined; now: number; label: string;
}) {
  const t = DASHBOARD_COPY[locale];
  const date = new Date(value + "T00:00:00Z");
  if (!Number.isFinite(date.valueOf())) return null;
  const remaining = now ? roomCalendarDays(value, zone, new Date(now)) : null;
  const display = new Intl.DateTimeFormat(lang[locale], { day: "numeric", month: "short", timeZone: "UTC" }).format(date);
  const num = new Intl.NumberFormat(lang[locale]);
  return <div className={styles.fact}>
    <dt>{label}</dt>
    <dd><time dateTime={value}>{display}</time>{remaining !== null &&
      <span className={styles.remaining}> · {remaining > 0 ? t.days.replace("{days}", num.format(remaining)) : remaining === 0 ? t.today : t.past}</span>}</dd>
  </div>;
}

export function RoomDashboard({ room, members, me, exchange, locale, busy, onNext }: {
  room: RoomSummary; members: Classmate[]; me: string; exchange?: ProgressExchange;
  locale: ProductLocale; busy: boolean; onNext: (action: RoomAction) => void;
}) {
  const [now, setNow] = useState(0);
  useEffect(() => {
    const update = () => setNow(Date.now());
    update();
    const clock = window.setInterval(update, 60_000);
    return () => window.clearInterval(clock);
  }, []);
  const t = DASHBOARD_COPY[locale];
  const { phase, action, saved, approved, ownSaved } = getRoomProgress(room, members, me, exchange);
  const hint = action === "invite" && !room.joining ? t.closedInvite :
    phase === "inPerson" ? t.hintInPerson :
    phase === "preparing" && !room.host && action === "letters" ? t.waitingDraw :
    t[hints[action]];
  const reveal = phase === "revealed" ? t.revealed : !room.exchangeDate ? t.pendingDate :
    !room.drawn ? t.afterDraw : !exchange ? t.needsCheck :
    exchange.ready ? room.host ? t.hostReady : t.waitingHost : t.waitingDay;
  const num = new Intl.NumberFormat(lang[locale]);
  const canShowDates = room.exchangeDate || (room.drawDate && !room.drawn);

  return <section data-ux-dashboard data-ux-stage={phase} className={styles.dashboard} aria-labelledby="room-stage-heading">
    <div className={styles.header}>
      <div>
        <p className={styles.kicker}><span aria-hidden="true">[&gt;]</span> {t.stageLabel}</p>
        <h2 id="room-stage-heading">{t[phase]}</h2>
      </div>
      {canShowDates && <dl className={styles.dates}>
        {!room.drawn && room.drawDate && <DateBadge locale={locale} value={room.drawDate} zone={room.timezone} now={now} label={t.drawDate} />}
        {room.exchangeDate && <DateBadge locale={locale} value={room.exchangeDate} zone={room.timezone} now={now} label={t.exchangeDate} />}
      </dl>}
    </div>
    <div className={styles.layout}>
      <div className={styles.next}>
        <p className={styles.kicker}>{t.next}</p>
        <p className={styles.hint}>{hint}</p>
        <button type="button" className="primary" data-ux-next={action} disabled={busy} onClick={() => onNext(action)}>{t[action]}</button>
      </div>
      <div className={styles.stats}>
        <div className={styles.meter}>
          <span id="room-wishlist-progress-label">{t.saved}</span>
          <span>{num.format(saved)}/{num.format(approved)}</span>
          <progress aria-labelledby="room-wishlist-progress-label" data-ux-progress value={saved} max={Math.max(1, approved)} />
        </div>
        <dl className={styles.facts}>
          <div className={styles.fact}><dt>{t.ownWishlist}</dt><dd>{ownSaved ? t.readyList : t.notReadyList}</dd></div>
          {exchange && <div className={styles.fact}><dt>{t.myGift}</dt><dd>{t[exchange.sent]}</dd></div>}
          {room.host && exchange?.totals && <div className={styles.fact}>
            <dt>{t.arrival}</dt><dd>{num.format(exchange.totals.received)}/{num.format(exchange.totals.total)}</dd>
          </div>}
          {room.drawing && <div className={styles.fact}><dt>{t.revealLabel}</dt><dd>{reveal}</dd></div>}
        </dl>
      </div>
    </div>
  </section>;
}
