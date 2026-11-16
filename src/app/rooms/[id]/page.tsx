import { notFound } from "next/navigation";
import { z } from "zod";
import { RoomEntry } from "./room-entry";

export default async function RoomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!z.uuid().safeParse(id).success) notFound();
  return <RoomEntry id={id.toLowerCase()} />;
}
