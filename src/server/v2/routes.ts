import type { RoomContext } from "./core";

export type RoomHandler = (ctx: RoomContext) => Promise<Response>;

// Only explicit module registrations; avoid arbitrary object keys or dynamic import paths.
export const roomHandlers: ReadonlyMap<string, RoomHandler> = new Map();
