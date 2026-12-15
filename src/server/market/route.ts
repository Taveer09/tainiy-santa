import { z } from "zod";
import { takeLimit, type RoomContext } from "../v2/core";
import { compareCatalogOffers, searchOffers } from "./catalog";
import { PreviewBlocked, previewProduct } from "./preview";

const productInput = z.strictObject({ url: z.string().trim().min(1).max(2048) });
const compareInput = z.strictObject({
  term: z.string().trim().min(2).max(96).regex(/^[\p{L}\p{N}][\p{L}\p{N} .,'/()+-]*$/u),
  maxMinor: z.number().int().min(1).max(100_000_000_000),
  currency: z.string().regex(/^[A-Z]{3}$/),
  region: z.string().regex(/^[A-Z]{2}$/),
});
const json = (data: unknown, status = 200) =>
  Response.json(data, { status, headers: { "Cache-Control": "private, no-store" } });

export async function handleMarket(ctx: RoomContext): Promise<Response> {
  if (ctx.request.method !== "POST" || ctx.tail || (ctx.target !== "preview" && ctx.target !== "compare")) {
    return json({ error: "Действие не найдено.", code: "MARKET_NOT_FOUND" }, 404);
  }
  const fields = (ctx.target === "preview" ? productInput : compareInput).safeParse(ctx.body);
  if (!fields.success) return json({ error: "Проверь данные запроса.", code: "MARKET_INPUT" }, 400);
  const allowed = await takeLimit(ctx.sql, "market:" + ctx.target + ":actor:" + ctx.me.id, 10, 60) &&
    await takeLimit(ctx.sql, "market:" + ctx.target + ":room:" + ctx.roomId, 80, 60);
  if (!allowed) return json({ error: "Слишком много запросов. Попробуй через минуту.", code: "MARKET_LIMIT" }, 429);
  if ("url" in fields.data) {
    try { return json(await previewProduct(fields.data.url)); }
    catch (error) {
      if (error instanceof PreviewBlocked) return json({ error: "Эту ссылку нельзя проверить. Впиши данные вручную.", code: "MARKET_LINK" }, 400);
      throw error;
    }
  }
  const { term, ...input } = fields.data;
  const result = await searchOffers({ ...input, terms: [term] });
  return json({ ...result, comparisons: compareCatalogOffers(result.offers) });
}
