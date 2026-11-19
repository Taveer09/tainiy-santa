"use client";

import { useState } from "react";
import { api } from "../request";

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

const dateFormat = new Intl.DateTimeFormat("ru", { dateStyle: "long", timeZone: "UTC" });

export function RoomsOverview() {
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
      setError((cause as Error).message);
    }
  }

  return <section className="room-management composer" style={{ marginTop: "2rem" }}>
    <button type="button" className="primary" aria-expanded={open} aria-controls="rooms-overview" onClick={toggle}>
      {open ? "Скрыть список комнат" : "Посмотреть все комнаты"}
    </button>
    <div id="rooms-overview" hidden={!open}>
      {error ? <p role="alert" className="error">{error}</p> :
        rooms === null ? <p role="status">Загружаем комнаты…</p> :
        rooms.length === 0 ? <p>Комнат пока нет.</p> :
        <ul>{rooms.map(room => <li key={room.id}>
          <h2>{room.title}</h2>
          <p>{room.closed ? "Комната закрыта" : room.joining ? "Вход по коду открыт" : "Вход по коду закрыт"}</p>
          <details>
            <summary>Участники ({room.participants})</summary>
            {room.participantNames.length ? <ul>
              {room.participantNames.map((name, index) => <li key={index}>{name}</li>)}
            </ul> : <p>В комнате пока никого нет.</p>}
          </details>
          {room.exchangeDate && <p>Обмен {dateFormat.format(new Date(room.exchangeDate))}</p>}
          {room.budget && <p>Бюджет: {room.budget}</p>}
          <p>{room.drawing ? room.drawn ? "Жеребьёвка проведена" : "Жеребьёвка на сайте ожидается" : "Жеребьёвка вне сайта"}</p>
        </li>)}</ul>}
    </div>
  </section>;
}
