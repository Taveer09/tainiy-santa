"use client";

import { useState } from "react";
import { calendarDay, makeRoomCalendar, type CalendarRoom } from "../../product/calendar";
import { useProductLocale } from "../locale";

const COPY = {
  ru: { action: "В календарь (.ics)", draw: "Жеребьёвка", exchange: "Обмен подарками", timeZone: "Часовой пояс комнаты", error: "Не удалось скачать календарь." },
  kk: { action: "Күнтізбеге (.ics)", draw: "Жеребе", exchange: "Сыйлық алмасу", timeZone: "Бөлменің уақыт белдеуі", error: "Күнтізбені жүктеп алу мүмкін болмады." },
  en: { action: "Calendar (.ics)", draw: "Draw", exchange: "Gift exchange", timeZone: "Room time zone", error: "Couldn't download the calendar." },
};

export function RoomCalendar({ room }: { room: CalendarRoom }) {
  const { locale } = useProductLocale();
  const copy = COPY[locale];
  const [error, setError] = useState(false);
  if (!calendarDay(room.exchangeDate) && !calendarDay(room.drawDate)) return null;
  return <>
    <button type="button" onClick={async () => {
      setError(false);
      try {
        const calendar = await makeRoomCalendar(room, copy);
        if (!calendar) return;
        const file = URL.createObjectURL(new Blob([calendar], { type: "text/calendar;charset=utf-8" }));
        const link = document.createElement("a");
        link.href = file;
        link.download = "tainiy-santa.ics";
        document.body.appendChild(link);
        link.click();
        link.remove();
        setTimeout(() => URL.revokeObjectURL(file), 10_000);
      } catch { setError(true); }
    }}>{copy.action}</button>
    {error && <span role="alert" className="error">{copy.error}</span>}
  </>;
}
