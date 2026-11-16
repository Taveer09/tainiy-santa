import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { messageInput, threadInput, wishlistInput } from "../../../contracts";
import { database } from "../../../server/db";
import { hashToken, issueToken, sessionCookie } from "../../../server/token";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

const headers = { "Cache-Control": "private, no-store" };
const reply = (value: unknown, status = 200) => NextResponse.json(value, { status, headers });
const error = (status: number, message: string) => reply({ error: message }, status);
const missing = () => error(404, "Страница не найдена");
const unauthorized = () => error(401, "Войдите по личному приглашению");
const cookieOptions = { httpOnly: true, sameSite: "lax" as const, secure: process.env.NODE_ENV === "production", path: "/" };
const empty = () => new NextResponse(null, { status: 204, headers });
const uuid = z.uuid();

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path.join("/");
  const method = request.method;
  if (method !== "GET" && request.headers.get("origin") !== (process.env.SITE_ORIGIN ?? request.nextUrl.origin)) {
    return error(403, "Запрос отклонён");
  }

  try {
    const cookie = request.cookies.get(sessionCookie)?.value;
    if (!cookie && !(path === "session" && method === "POST")) return unauthorized();
    const sql = database();
    if (path === "session" && method === "POST") {
      const input = z.object({ token: z.string().regex(/^[\w-]{43}$/) }).safeParse(await request.json().catch(() => null));
      if (!input.success) return unauthorized();
      const token = issueToken();
      const created = await sql`
        with redeemed as (
          update santa.invites set used = now()
          where hash = ${hashToken(input.data.token)} and used is null and revoked is null and expires > now()
            and exists (select from santa.event where closed_at is null)
          returning participant
        )
        insert into santa.sessions (hash, participant, expires)
        select ${hashToken(token)}, participant, now() + interval '30 days' from redeemed
        returning participant
      `;
      if (!created.length) {
        if (!cookie) return unauthorized();
        const [existing] = await sql`
          select 1 from santa.sessions s join santa.invites i on i.participant = s.participant
          where s.hash = ${hashToken(cookie)} and i.hash = ${hashToken(input.data.token)}
            and s.revoked is null and s.expires > now()
            and exists (select from santa.event where closed_at is null)
        `;
        return existing ? empty() : unauthorized();
      }
      const response = empty();
      response.cookies.set(sessionCookie, token, { ...cookieOptions, maxAge: 30 * 86400 });
      return response;
    }
    if (path === "session" && method === "DELETE") {
      if (cookie) await sql`update santa.sessions set revoked = now() where hash = ${hashToken(cookie)}`;
      const response = empty();
      response.cookies.set(sessionCookie, "", { ...cookieOptions, maxAge: 0 });
      return response;
    }
    if (!cookie) return unauthorized();
    const [me] = await sql`
      select p.id, p.name from santa.sessions s join santa.participants p on p.id = s.participant
      where s.hash = ${hashToken(cookie)} and s.revoked is null and s.expires > now()
        and exists (select from santa.event where closed_at is null)
    `;
    if (!me) return unauthorized();

    if (path === "class" && method === "GET") {
      const members = await sql`
        select p.id, p.name, w.updated from santa.participants p
        left join santa.wishlists w on w.participant = p.id order by p.name, p.id
      `;
      return reply({ me, members });
    }

    const fields = sql`w.items, w.avoid, w.surprise, w.version, w.updated`;
    const profile = path.match(/^class\/([^/]+)$/);
    if (profile && method === "GET" && uuid.safeParse(profile[1]).success) {
      const [member] = await sql`
        select p.id, p.name, ${fields} from santa.participants p
        join santa.wishlists w on w.participant = p.id where p.id = ${profile[1]}
      `;
      return member ? reply(member) : missing();
    }
    if (path === "me/wishlist") {
      if (method === "GET") {
        const [list] = await sql`select ${fields} from santa.wishlists w where participant = ${me.id}`;
        return list ? reply(list) : missing();
      }
      if (method === "PUT") {
        const list = wishlistInput.parse(await request.json());
        const [saved] = await sql`
          update santa.wishlists w set items = ${sql.json(list.items)}, avoid = ${list.avoid},
          surprise = ${list.surprise}, updated = now(), version = version + 1
          where participant = ${me.id} and version = ${list.version} returning ${fields}
        `;
        return saved ? reply(saved) : error(409, "Список изменился в другой вкладке. Скопируйте свой текст и обновите страницу.");
      }
    }

    if (path === "threads" && method === "GET") {
      return reply(await sql`
        select t.id, t.recipient = ${me.id} as incoming,
          case when t.sender = ${me.id} then p.name else 'Анонимный Санта' end as name
        from santa.threads t join santa.participants p on p.id = t.recipient
        where ${me.id} in (t.sender, t.recipient)
        order by (select max(created) from santa.messages where thread = t.id) desc
      `);
    }
    if (path === "threads" && method === "POST") {
      const { recipientId, body } = threadInput.parse(await request.json());
      const key = uuid.parse(request.headers.get("idempotency-key"));
      if (recipientId === me.id) return error(400, "Выберите одноклассника");
      return await sql.begin(async tx => {
        await tx`select pg_advisory_xact_lock(hashtextextended(${me.id}, 0))`;
        const [existing] = await tx`
          select t.id, t.recipient, m.body from santa.threads t
          join santa.messages m on m.thread = t.id and m.author = t.sender and m.request = t.request
          where t.sender = ${me.id} and t.request = ${key}
        `;
        if (existing) return existing.recipient === recipientId && existing.body === body
          ? reply({ id: existing.id }) : error(409, "Этот запрос уже использован");
        const [recipient] = await tx`select id from santa.participants where id = ${recipientId}`;
        if (!recipient) return missing();
        const [quota] = await tx`select count(*)::int as total from santa.threads where sender = ${me.id} and created > now() - interval '1 day'`;
        if (quota.total >= 5) return error(429, "Сегодня уже отправлено пять новых вопросов");
        const [thread] = await tx`insert into santa.threads (sender, recipient, request) values (${me.id}, ${recipientId}, ${key}) returning id`;
        await tx`insert into santa.messages (thread, author, body, request) values (${thread.id}, ${me.id}, ${body}, ${key})`;
        return reply({ id: thread.id }, 201);
      });
    }

    const channel = path.match(/^threads\/([^/]+)(\/messages)?$/);
    if (channel && uuid.safeParse(channel[1]).success) {
      const [thread] = await sql`
        select t.id, t.recipient = ${me.id} as incoming,
          case when t.sender = ${me.id} then p.name else 'Анонимный Санта' end as name
        from santa.threads t join santa.participants p on p.id = t.recipient
        where t.id = ${channel[1]} and ${me.id} in (t.sender, t.recipient)
      `;
      if (!thread) return missing();
      if (!channel[2] && method === "GET") {
        const messages = await sql`
          select id, body, author = ${me.id} as mine, created
          from santa.messages where thread = ${thread.id} order by created, id
        `;
        return reply({ thread, messages });
      }
      if (channel[2] && method === "POST") {
        const { body } = messageInput.parse(await request.json());
        const key = uuid.parse(request.headers.get("idempotency-key"));
        const [message] = await sql`
          insert into santa.messages (thread, author, body, request)
          values (${thread.id}, ${me.id}, ${body}, ${key})
          on conflict (thread, author, request) do update set body = santa.messages.body
          returning id, body
        `;
        return message.body === body ? reply({ id: message.id }) : error(409, "Этот запрос уже использован");
      }
    }
    return missing();
  } catch (cause) {
    if (cause instanceof z.ZodError || cause instanceof SyntaxError) return error(400, "Проверьте заполненные поля");
    return error(503, "Сайт временно недоступен. Попробуйте ещё раз.");
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
