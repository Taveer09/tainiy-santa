import type { Metadata } from "next";
import { ogCard } from "../og";
import { RoomLobby } from "./lobby";
import { roomCode } from "./lobby-input";

type Search = { searchParams: Promise<{ code?: string; mode?: string }> };

/* A group link (?code=) unfurls in chats as an invitation; the room's own title is never revealed to link previews. */
export async function generateMetadata({ searchParams }: Search): Promise<Metadata> {
  const { code } = await searchParams;
  if (typeof code !== "string" || !code) return {};
  const title = "Тебя зовут в Тайного Санту";
  const description = "Открой ссылку и впиши имя — сразу окажешься в комнате: вишлисты в конвертах, анонимные вопросы Санте, жеребьёвка.";
  // A page-level openGraph replaces the inherited one, so the shared card is named again.
  return { title, description, openGraph: { type: "website", locale: "ru_RU", siteName: "Тайный Санта", title, description, images: [ogCard] } };
}

export default async function RoomsPage({ searchParams }: Search) {
  const { code, mode } = await searchParams;
  const invite = typeof code === "string" ? roomCode(code) : "";
  return <RoomLobby initialCode={invite} invalidInvite={Boolean(code && !invite)} initialCreate={!code && mode === "create"} />;
}
