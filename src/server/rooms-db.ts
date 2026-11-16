import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function roomsDatabase() {
  const url = process.env.ROOMS_DATABASE_URL;
  if (!url) throw new Error("Rooms database is unavailable");
  return client ??= postgres(url, {
    max: 1,
    prepare: false,
    ssl: process.env.NODE_ENV === "production" ? "require" : undefined,
  });
}
