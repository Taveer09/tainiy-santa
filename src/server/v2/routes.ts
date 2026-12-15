import type { RoomContext } from "./core";
import { handleExchange } from "../exchange";
import { handleGift } from "../gift/route";
import { handleMarket } from "../market/route";

export type RoomHandler = (ctx: RoomContext) => Promise<Response>;

// Only explicit module registrations; never derive an import path from the request.
export const roomHandlers: ReadonlyMap<string, RoomHandler> = new Map([
  ["exchange", handleExchange],
  ["assistant", handleGift],
  ["budget", handleGift],
  ["market", handleMarket],
]);
