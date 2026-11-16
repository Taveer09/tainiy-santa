import { Board } from "./board";

export default function Home() {
  return <Board showRooms={Boolean(process.env.ROOMS_DATABASE_URL)} />;
}
