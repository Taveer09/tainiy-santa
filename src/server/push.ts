import { after } from "next/server";
import type { Sql } from "postgres";
import { sendNotification } from "web-push";
import { z } from "zod";

function isPushEndpoint(value: string) {
  try {
    const url = new URL(value);
    const host = url.hostname;
    return url.protocol === "https:" && !url.port && !url.username && !url.password && !url.hash && (
      host === "fcm.googleapis.com" || host === "android.googleapis.com" ||
      host === "updates.push.services.mozilla.com" || host === "web.push.apple.com" ||
      host.endsWith(".push.apple.com") || host.endsWith(".notify.windows.com")
    );
  } catch { return false; }
}

const endpoint = z.string().max(2048).refine(isPushEndpoint);
const input = z.discriminatedUnion("type", [
  z.object({ type: z.literal("status"), endpoint }),
  z.object({ type: z.literal("disable"), endpoint }),
  z.object({
    type: z.literal("enable"), endpoint,
    keys: z.object({ p256dh: z.string().regex(/^[\w-]{87}$/), auth: z.string().regex(/^[\w-]{22}$/) }),
  }),
]);

export function pushPublicKey() {
  return process.env.VAPID_PRIVATE_KEY && process.env.VAPID_PUBLIC_KEY || null;
}

export async function changePushSubscription(sql: Sql, scope: string, session: string, body: unknown) {
  const action = input.parse(body);
  const schema = scope === "class" ? "santa" : "game";
  const table = sql(`${schema}.push_subscriptions`);
  if (action.type === "status") {
    const [row] = await sql`select 1 from ${table} where scope=${scope} and endpoint=${action.endpoint} and session_hash=${session}`;
    return { enabled: Boolean(row) };
  }
  if (action.type === "disable") {
    await sql`delete from ${table} where scope=${scope} and endpoint=${action.endpoint} and session_hash=${session}`;
    return { enabled: false };
  }
  await sql`
    insert into ${table} (scope,endpoint,session_hash,p256dh,auth)
    values(${scope},${action.endpoint},${session},${action.keys.p256dh},${action.keys.auth})
    on conflict(scope,endpoint) do update set
      session_hash=excluded.session_hash, p256dh=excluded.p256dh, auth=excluded.auth
  `;
  return { enabled: true };
}

export function notifyMail(sql: Sql, scope: string, recipient: string) {
  const publicKey = pushPublicKey();
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  if (!publicKey || !privateKey) return;
  const schema = scope === "class" ? "santa" : "game";
  const table = sql(`${schema}.push_subscriptions`);
  after(async () => {
    const subscriptions = scope === "class" ? await sql`
      select p.endpoint,p.p256dh,p.auth,p.session_hash
      from santa.push_subscriptions p join santa.sessions s on s.hash=p.session_hash
      where p.scope=${scope} and s.participant=${recipient} and s.revoked is null and s.expires>now()
        and exists (select from santa.event where closed_at is null)
    ` : await sql`
      select p.endpoint,p.p256dh,p.auth,p.session_hash
      from game.push_subscriptions p join game.sessions s on s.hash=p.session_hash and s.room=${scope}
      join game.members m on m.room=s.room and m.id=s.member
      join game.rooms r on r.id=s.room
      where p.scope=${scope} and s.member=${recipient} and s.expires>now()
        and m.status='approved' and r.closed_at is null
    `;
    const path = scope === "class" ? "/" : "/rooms/" + scope;
    const payload = JSON.stringify({ path });
    await Promise.all(subscriptions.map(async row => {
      if (!isPushEndpoint(row.endpoint)) return;
      try {
        await sendNotification({ endpoint: row.endpoint, keys: { p256dh: row.p256dh, auth: row.auth } }, payload, {
          TTL: 21_600, timeout: 5_000,
          vapidDetails: { subject: "https://tainiy-santa.vercel.app", publicKey, privateKey },
        });
      } catch (cause) {
        const status = (cause as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await sql`delete from ${table} where scope=${scope} and endpoint=${row.endpoint} and session_hash=${row.session_hash}`;
        } else {
          console.error("Mail push delivery failed", { status: status ?? "network" });
        }
      }
    }));
  });
}
