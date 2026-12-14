import { z } from "zod";
import { type RoomContext, takeLimit } from "../v2/core";
import { compareCatalogOffers, searchOffers } from "../market/catalog";
import { buildBundles, maxMinor, resolveBudget, roomBudget } from "./budget";
import { localIdeas, spendingBand, type GiftProfile } from "./ideas";
import { suggest } from "./provider";
import { reserve } from "./quota";

const fields = z.strictObject({
  locale: z.enum(["ru","kk","en"]).default("ru"),
  region: z.enum(["KZ","RU","US","EU","other"]).optional(),
  messages: z.array(z.string().trim().min(1).max(240)).max(5).default([]),
  rejected: z.array(z.string().regex(/^[a-z]{2,16}$/)).max(24).default([]),
  limit: z.strictObject({
    minor: z.number().int().positive().max(maxMinor),
    currency: z.enum(["KZT","USD","EUR","RUB"]),
  }).optional(),
});
const product = z.string().min(1).max(160);
const shoppingFields = fields.extend({
  replacement: z.strictObject({keep:z.array(product).max(2), remove:product}).optional(),
});
const respond = (value: unknown, status = 200) => Response.json(value, {
  status, headers:{"Cache-Control":"private, no-store"},
});
const failure = (status:number, code:string) => respond({error:code, code}, status);

// The common room dispatcher authenticates the room-scoped cookie, checks origin,
// active room + approved membership and bounds the request before this handler.
export async function handleGift(ctx: RoomContext) {
  const { sql, roomId, me, action, request, target, tail, body } = ctx;
  if (target || tail || !["assistant","budget"].includes(action)) return failure(404,"NOT_FOUND");
  if (request.method !== "POST") return failure(405,"POST_REQUIRED");
  if (!me.drawing || !me.drawn_at) return failure(409,"NO_ASSIGNMENT");
  if (Buffer.byteLength(JSON.stringify(body ?? null)) > 8192) return failure(413,"TOO_LARGE");
  const parsed = (action === "budget" ? shoppingFields : fields).safeParse(body);
  if (!parsed.success) return failure(400,"BAD_FILTERS");
  const input: z.infer<typeof shoppingFields> = parsed.data;
  if (!(await takeLimit(sql,"gift:"+action+":"+me.id,action === "budget" ? 10 : 20,60)))
    return failure(429,"TOO_MANY");
  const [profile] = await sql<GiftProfile[]>`select w.items, w.avoid, w.surprise
    from game.draw d join game.wishlists w on w.room=d.room and w.participant=d.recipient
    join game.members m on m.room=d.room and m.id=d.recipient and m.status='approved'
    where d.room=${roomId} and d.giver=${me.id}`;
  if (!profile) return failure(409,"NO_ASSIGNMENT");
  const groupLimit = roomBudget(me.budget);
  const limit = resolveBudget(groupLimit, input.limit);
  if (!limit && input.limit) return failure(400,"ROOM_LIMIT");
  const region = input.region ?? (limit?.currency === "USD" ? "US" : limit?.currency === "RUB" ? "RU" : limit?.currency === "EUR" ? "EU" : "KZ");
  const { candidates, permits } = localIdeas(profile, input.locale, limit, input.messages, input.rejected);
  if (action === "budget") {
    if (!limit) return failure(422,"BUDGET_REQUIRED");
    // Search terms are fixed generic descriptions from the local shelf. No user
    // data, provider completions or item text can become an external query.
    const result = await searchOffers({
      terms: candidates.slice(0,3).map(g=>g.term),
      maxMinor:limit.minor, currency:limit.currency, region,
    });
    const eligible = result.offers.filter(p=>permits(p.title));
    const bundles = buildBundles(eligible,limit,input.replacement);
    const status = !eligible.length && result.status === "available" ? "empty" : result.status;
    return respond({status, limit, groupLimit, region, bundles, comparisons:compareCatalogOffers(eligible)});
  }
  const selection = await suggest({
    candidates, region, currency:limit?.currency, band:spendingBand(limit), turn:input.messages.length,
  }, {
    key:process.env.OPENROUTER_API_KEY?.trim(),
    reserve:()=>reserve(sql, roomId, me.id),
  });
  return respond({...selection, limit, groupLimit, region});
}
