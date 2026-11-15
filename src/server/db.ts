import postgres from "postgres";

let client: ReturnType<typeof postgres> | undefined;

export function database() {
  const url = process.env.DATABASE_URL;
  if (!url) throw new Error("Database is unavailable");
  return client ??= postgres(url, {
    max: 1,
    prepare: false,
    ssl: process.env.NODE_ENV === "production" ? "require" : undefined,
  });
}
