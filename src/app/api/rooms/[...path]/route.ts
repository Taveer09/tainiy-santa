import { randomInt } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { z } from "zod";
import { messageInput, threadInput, wishlistInput } from "../../../../contracts";
import { roomsDatabase } from "../../../../server/rooms-db";
import { changePushSubscription, notifyMail, pushPublicKey } from "../../../../server/push";
import { hashToken, issueToken } from "../../../../server/token";
import { BodyTooLarge, roomBody, takeLimit, validZone, type RoomContext } from "../../../../server/v2/core";
import { makeRoomDraw } from "../../../../server/v2/draw";
import { approveNewDevice, approvalCode, issuePersonalRecovery, redeemRecovery } from "../../../../server/v2/recovery";
import { roomHandlers } from "../../../../server/v2/routes";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
const headers = { "Cache-Control": "private, no-store" };
const reply = (data: unknown, status = 200) => NextResponse.json(data, { status, headers });
const fail = (status: number, error: string) => reply({ error }, status);
const missing = () => fail(404, "Комната или запись не найдена.");
const denied = () => fail(401, "Войди в комнату по коду или личной ссылке.");
const cookieName = "santa_room_session";
const uuid = z.uuid();
const name = z.string().trim().min(1).max(50);
const createInput = z.object({
  name, title: z.string().trim().min(1).max(70),
  exchangeDate: z.union([z.iso.date(), z.literal("")]),
  budget: z.string().trim().max(80),
  drawing: z.boolean(),
  timezone: z.string().trim().max(64).refine(validZone).default("Asia/Almaty"),
  drawDate: z.union([z.iso.date(), z.literal("")]).default(""),
}).refine(data => !data.drawDate || !data.exchangeDate || data.drawDate <= data.exchangeDate);
const roomCodeAlphabet = "23456789ABCDEFGHJKLMNPQRSTUVWXYZ";
const newRoomCode = () => Array.from({ length: 5 }, () => roomCodeAlphabet[randomInt(roomCodeAlphabet.length)]).join("");
const joinInput = z.object({ name, code: z.string().trim().toUpperCase().regex(/^(?:[2-9A-HJ-NP-Z]{5}|[A-F0-9]{10})$/) });
const tokenInput = z.string().regex(/^[\w-]{43}$/);
function roomsOrigin(request: NextRequest) {
  const configured = process.env.SITE_ORIGIN;
  if (configured) return configured.replace(/\/$/, "");
  const host = request.headers.get("host") ?? request.nextUrl.host;
  const protocol = process.env.NODE_ENV === "production" ? "https:" : request.nextUrl.protocol;
  return `${protocol}//${host}`;
}

function sessionResponse(room: string, token: string, data: Record<string, unknown> = {}) {
  const response = reply({ room, ...data });
  response.cookies.set(cookieName, token, {
    httpOnly: true, secure: process.env.NODE_ENV === "production", sameSite: "lax",
    path: "/api/rooms/" + room, maxAge: 90 * 86400,
  });
  return response;
}

async function handle(request: NextRequest, context: { params: Promise<{ path: string[] }> }) {
  const path = (await context.params).path;
  if (path.length > 4) return missing();
  const [roomId, action, target, tail] = path;
  const method = request.method;
  if (method !== "GET" && request.headers.get("origin") !== roomsOrigin(request)) return fail(403, "Запрос отклонён.");
  if (Number(request.headers.get("content-length")) > 48_000) return fail(413, "Слишком большой запрос.");
  try {
    const sql = roomsDatabase();
    const cookie = request.cookies.get(cookieName)?.value;
    const input = () => roomBody(request);
    const tooMany = () => fail(429, "Слишком много попыток. Попробуй позже.");
    if (method === "POST" && !action && (roomId === "create" || roomId === "join")) {
      const address = request.headers.get("x-vercel-forwarded-for") ?? "local";
      if (!await takeLimit(sql, roomId + ":" + address, roomId === "create" ? 8 : 60, 900)) return tooMany();
      if (roomId === "create") {
        const { title, name: organizer, exchangeDate, budget, drawing, timezone, drawDate } = createInput.parse(await input());
        if (timezone !== "Asia/Almaty" && !(await sql`select 1 from pg_timezone_names where name=${timezone}`).length)
          return fail(400, "Проверь часовой пояс.");
        const token = issueToken(), recovery = issueToken();
        const id = await sql.begin(async tx => {
          let room: { id: string } | undefined;
          for (let attempt = 0; attempt < 5 && !room; attempt++) {
            const code = newRoomCode();
            [room] = await tx<{ id: string }[]>`
              insert into game.rooms(code,title,exchange_date,budget,drawing,timezone,draw_date)
              values(${code},${title},${exchangeDate || null},${budget},${drawing},${timezone},${drawDate || null})
              on conflict (code) do nothing returning id
            `;
          }
          if (!room) throw new Error("Could not allocate a room code");
          const [member] = await tx`
            insert into game.members(room,name,host,status) values(${room.id},${organizer},true,'approved') returning id
          `;
          await tx`insert into game.wishlists(room,participant) values(${room.id},${member.id})`;
          await tx`insert into game.sessions(hash,room,member,expires) values(${hashToken(token)},${room.id},${member.id},now()+interval '90 days')`;
          await tx`insert into game.recovery(hash,room,member,expires,self_issued) values(${hashToken(recovery)},${room.id},${member.id},now()+interval '90 days',true)`;
          return String(room.id);
        });
        return sessionResponse(id, token, { recovery });
      }
      const { code, name: applicant } = joinInput.parse(await input());
      const token = issueToken(), recovery = issueToken();
      return await sql.begin(async tx => {
        const [room] = await tx`select id,joining,closed_at,drawn_at from game.rooms where code=${code} for update`;
        if (!room || room.closed_at) return missing();
        if (!room.joining || room.drawn_at) return fail(409, "Организатор закрыл вход по коду.");
        const [existing] = await tx`
          select 1 from game.members where room=${room.id} and status<>'declined' and lower(name)=lower(${applicant})
        `;
        if (existing) return fail(409, "Это имя уже есть в комнате. Попроси организатора дать личную ссылку или выбери другое имя.");
        const [size] = await tx`select count(*)::int as total from game.members where room=${room.id} and status<>'declined'`;
        if (size.total >= 50) return fail(409, "В комнате уже 50 участников.");
        const [member] = await tx`insert into game.members(room,name,status) values(${room.id},${applicant},'approved') returning id`;
        await tx`insert into game.sessions(hash,room,member,expires) values(${hashToken(token)},${room.id},${member.id},now()+interval '90 days')`;
        await tx`insert into game.wishlists(room,participant) values(${room.id},${member.id})`;
        await tx`insert into game.recovery(hash,room,member,expires,self_issued)
          values(${hashToken(recovery)},${room.id},${member.id},now()+interval '90 days',true)`;
        return sessionResponse(String(room.id), token, { recovery });
      });
    }

    if (!uuid.safeParse(roomId).success) return missing();
    if (action === "recover" && !target && method === "POST") {
      const { token } = z.object({ token: tokenInput }).strict().parse(await input());
      const address = request.headers.get("x-vercel-forwarded-for") ?? "local";
      if (!await takeLimit(sql, "recover:" + address, 60, 900)) return tooMany();
      const redeemed = await redeemRecovery(sql, roomId, token, cookie);
      if (!redeemed) return fail(401, "Эта личная ссылка уже использована или истекла.");
      if ("conflict" in redeemed) return fail(409, "В этой комнате уже открыт другой профиль. Сначала выйди из него.");
      return sessionResponse(roomId, redeemed.session, redeemed.data);
    }
    if (!cookie) return denied();
    if (action === "session" && method === "DELETE") {
      await sql`
        with revoked as (delete from game.pending_access where hash=${hashToken(cookie)} and room=${roomId})
        delete from game.sessions where hash=${hashToken(cookie)} and room=${roomId}
      `;
      const result = new NextResponse(null, { status: 204, headers });
      result.cookies.set(cookieName, "", { path: "/api/rooms/" + roomId, maxAge: 0 });
      return result;
    }
    const [me] = await sql<(RoomContext["me"] & {
      status: string; closed_at: Date | null; code: string;
    })[]>`
      select m.id,m.name,m.host,m.status,r.title,r.exchange_date::text as "exchangeDate",r.budget,
        r.timezone,r.draw_date::text as "drawDate",r.revealed_at,
        r.drawing,r.joining,r.drawn_at,r.closed_at,r.code
      from game.sessions s join game.members m on m.room=s.room and m.id=s.member
      join game.rooms r on r.id=s.room
      where s.hash=${hashToken(cookie)} and s.room=${roomId} and s.expires>now()
    `;
    if (!me) {
      if (action === "class" && method === "GET" && !target) {
        const [pending] = await sql`
          select p.member from game.pending_access p
          join game.rooms r on r.id=p.room
          where p.hash=${hashToken(cookie)} and p.room=${roomId} and p.expires>now() and r.closed_at is null
        `;
        if (pending)
          return reply({ pending: true, recoveryPending: true, approvalCode: approvalCode(cookie), me: { id: pending.member } });
      }
      return denied();
    }
    if (me.closed_at) return fail(410, "Организатор закрыл комнату.");
    if (me.status === "declined") return fail(403, "Организатор отклонил заявку.");
    if (action === "push" && !target && me.status === "approved") {
      const publicKey = pushPublicKey();
      if (method === "GET") return reply({ publicKey });
      if (method === "POST" && publicKey) {
        return reply(await changePushSubscription(sql, roomId, hashToken(cookie), await input()));
      }
    }
    if (action === "class" && method === "GET" && !target) {
      if (me.status === "pending") return reply({ pending: true, title: me.title });
      const [members, recipients] = await Promise.all([
        sql`select m.id,m.name,w.updated from game.members m join game.wishlists w on w.room=m.room and w.participant=m.id
          where m.room=${roomId} and m.status='approved' order by m.name,m.id`,
        sql`select m.id,m.name from game.draw d join game.members m on m.room=d.room and m.id=d.recipient
          where d.room=${roomId} and d.giver=${me.id}`,
      ]);
      return reply({
        me: { id: me.id, name: me.name }, members,
        room: {
          id: roomId, title: me.title, exchangeDate: me.exchangeDate, budget: me.budget, drawing: me.drawing,
          joining: me.joining, drawn: Boolean(me.drawn_at), host: me.host, recipient: recipients[0] ?? null,
          timezone: me.timezone, drawDate: me.drawDate, revealed: Boolean(me.revealed_at),
        },
      });
    }
    if (me.status !== "approved") return fail(403, "Заявка ждёт подтверждения организатора.");

    if (action === "me" && !tail && method === "POST") {
      if (target === "recovery") {
        if (!await takeLimit(sql, "recovery:self:" + me.id, 8, 900)) return tooMany();
        return reply({ token: await issuePersonalRecovery(sql, roomId, me.id) });
      }
      if (target === "confirm") {
        const { code } = z.object({ code: z.string().regex(/^\d{8}$/) }).strict().parse(await input());
        if (!await takeLimit(sql, "recovery:confirm:" + me.id, 8, 900)) return tooMany();
        return await approveNewDevice(sql, roomId, me.id, code) ? reply({ ok: true }) : missing();
      }
    }

    const extension = roomHandlers.get(action);
    if (extension) {
      const response = await extension({ sql, request, roomId, me, action, target, tail, body: await input() });
      response.headers.set("Cache-Control", "private, no-store");
      response.headers.set("X-Content-Type-Options", "nosniff");
      return response;
    }

    if (action === "manage") {
      if (!me.host) return missing();
      if (method === "GET" && !target) {
        const members = await sql`select id,name,status,host from game.members where room=${roomId} and status<>'declined' order by created_at,id`;
        return reply({ code: me.code, joining: me.joining, drawn: Boolean(me.drawn_at), drawing: me.drawing, members });
      }
      if (method !== "POST" || target || tail) return missing();
      const command = z.discriminatedUnion("type", [
        z.object({ type: z.literal("approval"), member: uuid, approve: z.boolean() }),
        z.object({ type: z.literal("joining"), open: z.boolean() }),
        z.object({ type: z.literal("recovery"), member: uuid }),
        z.object({ type: z.literal("draw") }),
        z.object({ type: z.literal("shorten-code") }),
        z.object({ type: z.literal("close") }),
      ]).parse(await input());
      if (command.type === "recovery" && !await takeLimit(sql, "recovery:help:" + me.id, 60, 900)) return tooMany();
      return await sql.begin(async tx => {
        const [room] = await tx`select id,code,drawing,drawn_at,closed_at from game.rooms where id=${roomId} for update`;
        if (!room || room.closed_at) return fail(410, "Комната уже закрыта.");
        if (command.type === "shorten-code") {
          if (room.code.length === 5) return reply({ code: room.code });
          for (let attempt = 0; attempt < 5; attempt++) {
            const code = newRoomCode();
            try {
              await tx.savepoint(savepoint => savepoint`
                update game.rooms set code=${code} where id=${roomId}
              `);
              return reply({ code });
            } catch (cause) {
              if (!(cause instanceof Error && "code" in cause && cause.code === "23505")) throw cause;
            }
          }
          return fail(503, "Не удалось подобрать короткий код. Попробуй ещё раз.");
        }
        if (command.type === "close") {
          await tx`update game.rooms set joining=false,closed_at=now() where id=${roomId}`;
        } else if (command.type === "joining") {
          if (room.drawn_at && command.open) return fail(409, "Жеребьёвка уже прошла.");
          await tx`update game.rooms set joining=${command.open} where id=${roomId}`;
        } else if (command.type === "approval") {
          if (room.drawn_at) return fail(409, "Жеребьёвка уже прошла.");
          const status = command.approve ? "approved" : "declined";
          const [member] = await tx`update game.members set status=${status} where room=${roomId} and id=${command.member} and status='pending' returning id`;
          if (!member) return missing();
          if (command.approve) await tx`insert into game.wishlists(room,participant) values(${roomId},${member.id})`;
        } else if (command.type === "recovery") {
          const [member] = await tx`select id from game.members where room=${roomId} and id=${command.member} and status<>'declined'`;
          if (!member) return missing();
          const token = issueToken();
          await tx`insert into game.recovery(hash,room,member,expires) values(${hashToken(token)},${roomId},${member.id},now()+interval '7 days')`;
          return reply({ token });
        } else {
          if (!room.drawing) return fail(409, "Эта комната играет с очной жеребьёвкой.");
          if (room.drawn_at) return reply({ ok: true });
          const members = await tx`select id,status from game.members where room=${roomId} and status<>'declined'`;
          if (members.some(member => member.status === "pending")) return fail(409, "Сначала обработай все заявки.");
          if (members.length < 2) return fail(409, "Для жеребьёвки нужно минимум два участника.");
          const pairs = makeRoomDraw(roomId, members.map(person => person.id));
          await tx`insert into game.draw ${tx(pairs, "room", "giver", "recipient")}`;
          await tx`update game.rooms set drawn_at=now(),joining=false where id=${roomId}`;
        }
        return reply({ ok: true });
      });
    }

    const fields = sql`w.items,w.avoid,w.surprise,w.version,w.updated`;
    if (action === "class" && method === "GET" && uuid.safeParse(target).success && !tail) {
      const [profile] = await sql`
        select m.id,m.name,${fields} from game.members m join game.wishlists w on w.room=m.room and w.participant=m.id
        where m.room=${roomId} and m.id=${target} and m.status='approved'
      `;
      return profile ? reply(profile) : missing();
    }
    if (action === "me" && target === "wishlist" && !tail) {
      if (method === "GET") {
        const [list] = await sql`select ${fields} from game.wishlists w where room=${roomId} and participant=${me.id}`;
        return list ? reply(list) : missing();
      }
      if (method === "PUT") {
        const list = wishlistInput.parse(await input());
        const [saved] = await sql`
          update game.wishlists w set items=${sql.json(list.items)},avoid=${list.avoid},surprise=${list.surprise},updated=now(),version=version+1
          where room=${roomId} and participant=${me.id} and version=${list.version} returning ${fields}
        `;
        return saved ? reply(saved) : fail(409, "Список изменился в другой вкладке. Обнови страницу.");
      }
    }
    if (action !== "threads") return missing();
    const view = sql`t.id,t.recipient=${me.id} as incoming,
      case when t.sender=${me.id} then m.name else 'Анонимный Санта' end as name`;
    if (!target && method === "GET") {
      return reply(await sql`
        select ${view} from game.threads t join game.members m on m.room=t.room and m.id=t.recipient
        where t.room=${roomId} and not t.is_exchange and ${me.id} in (t.sender,t.recipient)
        order by (select max(created) from game.messages where room=t.room and thread=t.id) desc
      `);
    }
    if (!target && method === "POST") {
      const { recipientId, body } = threadInput.parse(await input());
      const key = uuid.parse(request.headers.get("idempotency-key"));
      if (recipientId === me.id) return fail(400, "Выбери другого участника.");
      const result = await sql.begin(async tx => {
        await tx`select pg_advisory_xact_lock(hashtextextended(${me.id},0))`;
        const [member] = await tx`select id from game.members where room=${roomId} and id=${recipientId} and status='approved'`;
        if (!member) return missing();
        const [existing] = await tx`
          select t.id,t.recipient,m.body from game.threads t join game.messages m on m.room=t.room and m.thread=t.id and m.request=t.request and m.author=t.sender
          where t.room=${roomId} and not t.is_exchange and t.sender=${me.id} and t.request=${key}
        `;
        if (existing) return existing.recipient === recipientId && existing.body === body ? reply({ id: existing.id }) : fail(409, "Этот запрос уже использован.");
        const [quota] = await tx`select count(*)::int as total from game.threads where room=${roomId} and not is_exchange and sender=${me.id} and created>now()-interval '1 day'`;
        if (quota.total >= 5) return fail(429, "Сегодня уже отправлено пять новых вопросов.");
        const [thread] = await tx`insert into game.threads(room,sender,recipient,request) values(${roomId},${me.id},${recipientId},${key}) returning id`;
        await tx`insert into game.messages(room,thread,author,request,body) values(${roomId},${thread.id},${me.id},${key},${body})`;
        return reply({ id: thread.id }, 201);
      });
      if (result.status === 201) notifyMail(sql, roomId, recipientId);
      return result;
    }
    if (!uuid.safeParse(target).success) return missing();
    const [thread] = await sql`
      select ${view}, case when t.sender=${me.id} then t.recipient else t.sender end as other
      from game.threads t join game.members m on m.room=t.room and m.id=t.recipient
      where t.room=${roomId} and not t.is_exchange and t.id=${target} and ${me.id} in (t.sender,t.recipient)
    `;
    if (!thread) return missing();
    if (!tail && method === "GET") {
      const { other, ...summary } = thread;
      const messages = await sql`
        select id,body,author=${me.id} as mine,created from game.messages
        where room=${roomId} and thread=${thread.id} order by created,id
      `;
      return reply({ thread: summary,messages });
    }
    if (tail === "messages" && method === "POST") {
      const { body } = messageInput.parse(await input());
      const key = uuid.parse(request.headers.get("idempotency-key"));
      const result = await sql.begin(async tx => {
        await tx`select pg_advisory_xact_lock(hashtextextended(${me.id},0))`;
        const [existing] = await tx`
          select id,body from game.messages where room=${roomId} and thread=${thread.id} and author=${me.id} and request=${key}
        `;
        if (existing) return existing.body === body ? reply({ id: existing.id }) : fail(409, "Этот запрос уже использован.");
        const [quota] = await tx`
          select count(*)::int as total from game.messages where room=${roomId} and author=${me.id}
            and created>now()-interval '1 minute'
        `;
        if (quota.total >= 20) return tooMany();
        const [saved] = await tx`
          insert into game.messages(room,thread,author,request,body)
          values(${roomId},${thread.id},${me.id},${key},${body}) returning id
        `;
        return String(saved.id);
      });
      if (typeof result !== "string") return result;
      notifyMail(sql, roomId, thread.other);
      return reply({ id: result });
    }
    return missing();
  } catch (cause) {
    if (cause instanceof BodyTooLarge) return fail(413, "Слишком большой запрос.");
    if (cause instanceof z.ZodError || cause instanceof SyntaxError) return fail(400, "Проверь заполненные поля.");
    const code = typeof cause === "object" && cause !== null && "code" in cause ? String(cause.code) : "UNKNOWN";
    console.error("Room request failed", { code: /^[A-Z0-9_]{1,32}$/.test(code) ? code : "UNKNOWN", method });
    return fail(503, "Комнаты временно недоступны. Попробуй ещё раз.");
  }
}

export { handle as GET, handle as POST, handle as PUT, handle as DELETE };
