import { RoomLobby } from "./lobby";

export default async function RoomsPage({ searchParams }: { searchParams: Promise<{ code?: string; mode?: string }> }) {
  const { code, mode } = await searchParams;
  return <RoomLobby
    initialCode={typeof code === "string" ? code.slice(0, 10).toUpperCase() : ""}
    initialCreate={mode === "create"}
  />;
}
