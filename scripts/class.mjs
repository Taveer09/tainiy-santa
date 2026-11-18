import { readFile } from "node:fs/promises";
import { createHash, randomBytes } from "node:crypto";
import postgres from "postgres";

const [action, ...args] = process.argv.slice(2);
const url = process.env.ADMIN_DATABASE_URL;
if (!url) throw new Error("Set ADMIN_DATABASE_URL");
const sql = postgres(url, { max: 1, prepare: false });

async function invite(tx, id, origin) {
  const token = randomBytes(32).toString("base64url");
  const hash = createHash("sha256").update(token).digest("hex");
  await tx`insert into santa.invites (hash, participant, expires) values (${hash}, ${id}, 'infinity'::timestamptz)`;
  return new URL("/join#token=" + token, origin).href;
}

try {
  if (action === "migrate") {
    await sql.unsafe(await readFile(new URL("../db/schema.sql", import.meta.url), "utf8"));
  } else if (action === "grant") {
    const [role] = args;
    if (!role || !/^[a-z][a-z0-9_]{0,62}$/.test(role)) throw new Error("Pass an existing restricted Postgres role");
    await sql.begin(async tx => {
      await tx`grant usage on schema santa to ${tx(role)}`;
      await tx`grant select on all tables in schema santa to ${tx(role)}`;
      await tx`grant update (used) on santa.invites to ${tx(role)}`;
      await tx`grant insert, update (revoked) on santa.sessions to ${tx(role)}`;
      await tx`grant update on santa.wishlists to ${tx(role)}`;
      await tx`grant insert on santa.threads, santa.messages to ${tx(role)}`;
      await tx`grant update (body) on santa.messages to ${tx(role)}`;
      await tx`grant insert, update, delete on santa.push_subscriptions to ${tx(role)}`;
    });
  } else if (action === "seed" || action === "reissue") {
    const origin = new URL(process.env.SITE_ORIGIN ?? "http://localhost:3000").origin;
    if (action === "seed") {
      const [file] = args;
      const names = JSON.parse(await readFile(file, "utf8"));
      if (!Array.isArray(names) || names.length !== 14 || names.some(name => typeof name !== "string" || !name.trim() || name.trim().length > 50)) {
        throw new Error("Supply a JSON array of 14 display names (1–50 characters)");
      }
      const links = await sql.begin(async tx => {
        const [event] = await tx`select closed_at from santa.event for update`;
        const [existing] = await tx`select id from santa.participants limit 1`;
        if (existing || event.closed_at) throw new Error("Seed requires a fresh, open database");
        const result = [];
        for (const name of names) {
          const [person] = await tx`insert into santa.participants (name) values (${name.trim()}) returning id, name`;
          await tx`insert into santa.wishlists (participant) values (${person.id})`;
          result.push({ ...person, link: await invite(tx, person.id, origin) });
        }
        return result;
      });
      console.log(JSON.stringify(links, null, 2));
    } else {
      const [id, option] = args;
      if (!id || (option && option !== "--revoke")) throw new Error("Usage: reissue UUID [--revoke]");
      const link = await sql.begin(async tx => {
        const [event] = await tx`select closed_at from santa.event for update`;
        if (event.closed_at) throw new Error("Event is closed");
        if (option === "--revoke") {
          await tx`update santa.invites set revoked = now() where participant = ${id} and revoked is null`;
          await tx`update santa.sessions set revoked = now() where participant = ${id} and revoked is null`;
        }
        return invite(tx, id, origin);
      });
      console.log(link);
    }
  } else if (action === "close" && args[0] === "--confirm") {
    await sql.begin(async tx => {
      await tx`update santa.event set closed_at = coalesce(closed_at, now())`;
      await tx`update santa.invites set revoked = now() where revoked is null`;
      await tx`update santa.sessions set revoked = now() where revoked is null`;
    });
    console.log("Access closed");
  } else throw new Error("Use migrate, grant ROLE, seed names.json, reissue UUID [--revoke], or close --confirm");
} finally {
  await sql.end();
}
