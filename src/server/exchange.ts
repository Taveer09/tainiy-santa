import { randomUUID } from "node:crypto";
import type { TransactionSql } from "postgres";
import { z } from "zod";
import type { ChatView, ExchangeSide, ExchangeView, GiftView } from "../exchange-contracts";
import { takeLimit, type RoomContext } from "./v2/core";

const headers = { "Cache-Control": "private, no-store", "X-Content-Type-Options": "nosniff" };
const reply = (data: unknown, status = 200) => Response.json(data, { status, headers });
const failure = (status: number, code: string) => reply({ code, error: code }, status);
const missing = () => failure(404, "EXCHANGE_UNAVAILABLE");
const ok = () => reply({ ok: true });
const text = z.string().trim().max(500).refine(value => !value.includes("\0"));
const photoPrefix = "data:image/jpeg;base64,";
const thanksInput = z.strictObject({
  text, photo: z.string().max(43_000).nullable().optional(),
});

type RoomLock = {
  title: string; name: string; host: boolean; timezone: string;
  ready: boolean; revealed: Date | null;
};
type Gift = {
  bought: boolean; shipped: boolean; received: boolean;
  thanks: string | null; photo: boolean;
};
function giftView(gift: Gift): GiftView {
  return {
    status: gift.received ? "received" : gift.shipped ? "shipped" : gift.bought ? "bought" : "pending",
    thanks: gift.received ? gift.thanks : null,
    hasPhoto: gift.received && gift.photo,
  };
}

/** Only look up identities for the chain after the server's civil day and reveal gate. */
async function view(tx: TransactionSql, { roomId, me }: RoomContext, room: RoomLock) {
  const rows = await tx<(Gift & { giving: boolean })[]>`
    select giver=${me.id} as giving, bought_at is not null as bought, shipped_at is not null as shipped,
           received_at is not null as received, thanks_text as thanks, thanks_photo is not null as photo
      from game.draw where room=${roomId} and ${me.id} in (giver,recipient)`;
  const sending = rows.find(row => row.giving);
  const getting = rows.find(row => !row.giving);
  if (!sending || !getting) return missing();
  const [guess] = await tx`select guessed from game.guesses where room=${roomId} and member=${me.id}`;
  const state: ExchangeView = {
    recipient: giftView(sending), santa: giftView(getting), guessedId: guess?.guessed ?? null,
    ready: room.ready, timezone: room.timezone,
  };
  if (room.host) {
    const [counts] = await tx<NonNullable<ExchangeView["totals"]>[]>`
      select count(*)::int as total, count(bought_at)::int as bought,
             count(shipped_at)::int as shipped, count(received_at)::int as received
        from game.draw where room=${roomId}`;
    state.totals = counts;
  }
  if (room.ready && room.revealed) {
    const links = await tx<{ giver: string; recipient: string; sender: string; receiver: string }[]>`
      select d.giver,d.recipient,g.name as sender,r.name as receiver from game.draw d
      join game.members g on g.room=d.room and g.id=d.giver
      join game.members r on r.room=d.room and r.id=d.recipient
      where d.room=${roomId} order by d.giver`;
    const secret = links.find(row => row.recipient === me.id);
    if (!secret) return missing();
    // Walk every cycle, including valid pre-migration assignments. IDs stay on the server.
    const next = new Map(links.map(row => [row.giver, row]));
    const chain: { from: string; to: string }[] = [];
    for (const start of links) {
      let edge = next.get(start.giver);
      while (edge) {
        chain.push({ from: edge.sender, to: edge.receiver });
        next.delete(edge.giver);
        edge = next.get(edge.recipient);
      }
    }
    state.reveal = {
      chain,
      story: {
        groupName: room.title, timezone: room.timezone, revealedAt: room.revealed.toISOString(),
        me: { displayName: room.name }, santa: { displayName: secret.sender },
        guess: !guess ? "none" : guess.guessed === secret.giver ? "right" : "wrong",
      },
    };
  }
  return reply(state);
}

/** JPEG previews only. Do not store external URLs, raw uploads, filenames or EXIF. */
async function cleanPhoto(value: string) {
  if (!value.startsWith(photoPrefix)) return null;
  const raw = value.slice(photoPrefix.length);
  const bytes = Buffer.from(raw, "base64");
  if (bytes.length < 4 || bytes.length > 32_000 || bytes.toString("base64") !== raw ||
      bytes.readUInt16BE(0) !== 0xffd8 || bytes.readUInt16BE(bytes.length - 2) !== 0xffd9) return null;
  const { default: sharp } = await import("sharp");
  try {
    const input = sharp(bytes, { limitInputPixels: 800 * 800, failOn: "warning" });
    const meta = await input.metadata();
    if (meta.format !== "jpeg" || meta.width > 800 || meta.height > 800 || (meta.pages ?? 1) > 1) return null;
    const processed = await input.rotate().resize(640, 640, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 80 }).toBuffer();
    return processed.length <= 120_000 ? processed : null;
  } catch { return null; }
}

/** Only the receiving member may write a thank-you. Only their pair may read it. */
async function thanks(tx: TransactionSql, { roomId, me, body }: RoomContext) {
  const parsed = thanksInput.parse(body);
  const [row] = await tx`
    select received_at, thanks_photo is not null as photo
    from game.draw where room=${roomId} and recipient=${me.id}`;
  if (!row?.received_at) return failure(409, "RECEIVE_FIRST");
  if (!parsed.text && !(parsed.photo === undefined ? row.photo : parsed.photo)) return failure(400, "EMPTY_THANKS");
  let image: Buffer | null = null;
  if (typeof parsed.photo === "string") {
    image = await cleanPhoto(parsed.photo);
    if (!image) return failure(400, "BAD_PHOTO");
  }
  await tx`update game.draw set thanks_text=${parsed.text || null},
              thanks_photo=case when ${parsed.photo === undefined} then thanks_photo else ${image}::bytea end
           where room=${roomId} and recipient=${me.id}`;
  return ok();
}

async function getPhoto(tx: TransactionSql, { roomId, me }: RoomContext, side: ExchangeSide) {
  const [photo] = await tx`select thanks_photo from game.draw where room=${roomId}
    and received_at is not null and ${side === "santa" ? tx`recipient` : tx`giver`}=${me.id}`;
  if (!photo?.thanks_photo) return missing();
  return new Response(new Uint8Array(photo.thanks_photo), {
    headers: { ...headers, "Content-Type": "image/jpeg", "Content-Disposition": 'inline; filename="thanks.jpg"' },
  });
}

async function chat(tx: TransactionSql, { roomId, me, request, body }: RoomContext, side: ExchangeSide) {
  // A member chooses a direction, never a peer, thread or sender. Ordinary mail is separate.
  const [pair] = await tx`
    select d.giver,d.recipient,t.id from game.draw d left join game.threads t
      on t.room=d.room and t.sender=d.giver and t.recipient=d.recipient and t.is_exchange
    where d.room=${roomId} and ${side === "santa" ? tx`d.recipient` : tx`d.giver`}=${me.id}`;
  if (!pair) return missing();
  if (request.method === "GET") {
    const page = z.coerce.number().int().min(0).max(100_000).parse(new URL(request.url).searchParams.get("page") ?? 0);
    const rows = pair.id ? await tx<ChatView["messages"]>`
      select author=${me.id} as mine,body from game.messages where room=${roomId} and thread=${pair.id}
      order by created desc,id desc limit 41 offset ${page * 40}` : [];
    return reply({ messages: rows.slice(0,40).reverse(), older: rows.length > 40 } satisfies ChatView);
  }
  const input = z.strictObject({ body: text.refine(v => v.length > 0) }).parse(body);
  const key = z.uuid().parse(request.headers.get("Idempotency-Key"));
  if (pair.id) {
    const [prior] = await tx`select body from game.messages where room=${roomId} and thread=${pair.id}
        and author=${me.id} and request=${key}`;
    if (prior) return prior.body === input.body ? ok() : failure(409, "KEY_REUSED");
  }
  await tx`select pg_advisory_xact_lock(hashtextextended(${me.id},0))`;
  // The room row is locked. Retries do not consume message quota or create empty threads.
  const [rate] = await tx`
    select count(*)::int as hourly, count(*) filter (where created > now()-interval '1 minute')::int as recent
    from game.messages where room=${roomId} and author=${me.id} and created > now()-interval '1 hour'`;
  if (rate.recent >= 15 || rate.hourly >= 150) return failure(429, "SLOW_DOWN");
  let thread = pair.id;
  if (!thread) {
    const [fresh] = await tx`insert into game.threads(room,sender,recipient,request,is_exchange)
          values(${roomId},${pair.giver},${pair.recipient},${randomUUID()},true) returning id`;
    thread = fresh.id;
  }
  await tx`insert into game.messages(room,thread,author,request,body,created)
       values(${roomId},${thread},${me.id},${key},${input.body},clock_timestamp())`;
  return reply({ ok: true }, 201);
}

export async function handleExchange(ctx: RoomContext): Promise<Response> {
  const { sql, me, roomId, request, target, tail, body } = ctx;
  const method = request.method;
  if (!me.drawing || !me.drawn_at) return missing();
  if (target === "thanks" && method === "PUT" && !await takeLimit(sql, "thanks:" + me.id, 8, 60))
    return failure(429, "SLOW_DOWN");
  return sql.begin(async tx => {
    // Serialize guesses with reveal; verify the actual server date even for repeated reads.
    const [room] = await tx<RoomLock[]>`
      select r.title,m.name,m.host,r.timezone,r.revealed_at as revealed,
        (r.exchange_date is not null and (now() at time zone r.timezone)::date>=r.exchange_date) as ready
      from game.rooms r join game.members m on r.id=m.room
      where r.id=${roomId} and m.id=${me.id} and m.status='approved' and r.closed_at is null
        and r.drawn_at is not null and r.drawing
        and exists (select 1 from game.draw d where d.room=r.id and d.giver=m.id)
      ${method === "GET" ? tx`for share of r` : tx`for update of r`}`;
    if (!room) return missing();
    if (target === "photo" && method === "GET" && (tail === "santa" || tail === "recipient")) return getPhoto(tx, ctx, tail);
    if (target === "chat" && (method === "GET" || method === "POST") &&
        (tail === "santa" || tail === "recipient")) return chat(tx, ctx, tail);
    if (tail) return missing();
    if (!target && method === "GET") return view(tx, ctx, room);
    if (target === "guess" && method === "PUT") {
      if (room.revealed) return failure(409, "CLOSED_GUESS");
      const { guessedId } = z.strictObject({ guessedId: z.uuid() }).parse(body);
      const [valid] = await tx`select 1 from game.draw where room=${roomId} and giver=${guessedId} and giver<>${me.id}`;
      if (!valid) return failure(400, "INVALID_GUESS");
      await tx`insert into game.guesses(room,member,guessed) values(${roomId},${me.id},${guessedId})
               on conflict(room,member) do update set guessed=excluded.guessed`;
      return ok();
    }
    if (target === "reveal" && method === "POST") {
      if (!room.host) return missing();
      z.strictObject({}).parse(body ?? {});
      if (!room.ready) return failure(409, "TOO_EARLY");
      if (!room.revealed) await tx`update game.rooms set revealed_at=clock_timestamp() where id=${roomId}`;
      return ok();
    }
    if (target === "thanks" && method === "PUT") return thanks(tx, ctx);
    if (target === "status" && method === "PUT") {
      const { status } = z.strictObject({ status: z.enum(["bought", "shipped", "received"]) }).parse(body);
      // The recipient may confirm an in-person handover even if the giver forgot to mark it.
      if (status === "received") {
        await tx`update game.draw set received_at=coalesce(received_at,clock_timestamp())
          where room=${roomId} and recipient=${me.id}`;
      } else if (status === "bought") {
        await tx`update game.draw set bought_at=coalesce(bought_at,clock_timestamp())
          where room=${roomId} and giver=${me.id} and received_at is null`;
      } else {
        const [updated] = await tx`update game.draw set shipped_at=coalesce(shipped_at,clock_timestamp())
          where room=${roomId} and giver=${me.id} and bought_at is not null
          and (received_at is null or shipped_at is not null) returning 1`;
        if (!updated) return failure(409, "BUY_FIRST");
      }
      return ok();
    }
    return missing();
  });
}
