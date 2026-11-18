import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function roomsDatabase() {
  const url = process.env.ROOMS_DATABASE_URL;
  if (!url) throw new Error("Rooms database is unavailable");
  return client ??= postgres(url, {
    max: 1,
    prepare: false,
    connect_timeout: 5,
    idle_timeout: 15,
    max_lifetime: 60,
    connection: { statement_timeout: 8_000, lock_timeout: 3_000 },
    ssl: process.env.NODE_ENV === "production" ? "require" : undefined,
  });
}
