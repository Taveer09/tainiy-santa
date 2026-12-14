"use client";

import { describeRequestError } from "../../product/request-copy";

import { useState } from "react";
import { api } from "../request";
import { useProductLocale } from "../locale";
import { ROOM_COPY, roomProblem } from "../../product/room-copy";
import { LOCALE_TAG } from "../../product/locale";

type Room = {
  id: string;
  title: string;
  exchangeDate: string | null;
  budget: string;
  joining: boolean;
  closed: boolean;
  drawing: boolean;
  drawn: boolean;
  participants: number;
  participantNames: string[];
};

export function RoomsOverview() {
  const { locale } = useProductLocale();
  const t = ROOM_COPY[locale];
  const dateFormat = new Intl.DateTimeFormat(LOCALE_TAG[locale], { dateStyle: "long", timeZone: "UTC" });
  const [open, setOpen] = useState(false);
  const [rooms, setRooms] = useState<Room[] | null>(null);
  const [error, setError] = useState("");

  async function toggle() {
    if (open) {
      setOpen(false);
      return;
    }
    setOpen(true);
    setRooms(null);
    setError("");
    try {
      setRooms(await api<Room[]>("rooms-overview"));
    } catch (cause) {
      setError(describeRequestError(cause, locale));
    }
  }

  return <section className="room-management composer" style={{ marginTop: "2rem" }}>
    <button type="button" className="primary" aria-expanded={open} aria-controls="rooms-overview" onClick={toggle}>
      {open ? t.hideRooms : t.listRooms}
    </button>
    <div id="rooms-overview" hidden={!open}>
      {error ? <p role="alert" className="error">{roomProblem(locale, error)}</p> :
        rooms === null ? <p role="status">{t.loading}</p> :
        rooms.length === 0 ? <p>{t.noRooms}</p> :
        <ul>{rooms.map(room => <li key={room.id}>
          <h2>{room.title}</h2>
          <p>{room.closed ? t.closed : room.joining ? t.entryOpen : t.entryClosed}</p>
          <details>
            <summary>{t.participants} ({room.participants})</summary>
            {room.participantNames.length ? <ul>
              {room.participantNames.map((name, index) => <li key={index}>{name}</li>)}
            </ul> : <p>{t.noParticipants}</p>}
          </details>
          {room.exchangeDate && <p>{t.exchange} {dateFormat.format(new Date(room.exchangeDate))}</p>}
          {room.budget && <p>{t.budget}: {room.budget}</p>}
          <p>{room.drawing ? room.drawn ? t.drawn : t.drawPending : t.drawOffline}</p>
        </li>)}</ul>}
    </div>
  </section>;
}
