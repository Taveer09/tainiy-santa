import { z } from "zod";

const giftUrl = z.string().max(2048).pipe(z.union([z.literal(""), z.url({ protocol: /^https?$/ })]));
export const wishlistInput = z.object({
  items: z.array(z.object({
    id: z.uuid(),
    title: z.string().trim().min(1).max(120),
    url: giftUrl.optional(),
    note: z.string().trim().max(300).optional(),
  })).max(12),
  avoid: z.string().trim().max(500),
  surprise: z.boolean(),
  version: z.number().int().nonnegative(),
});
export const messageInput = z.object({ body: z.string().trim().min(1).max(500) });
export const threadInput = messageInput.extend({ recipientId: z.uuid() });
export type Wishlist = z.infer<typeof wishlistInput> & { updated?: string | null };
export type Classmate = { id: string; name: string; updated: string | null };
export type Thread = { id: string; name: string; incoming: boolean };
export type Message = { id: string; body: string; mine: boolean; created: string };

export type RoomSummary = {
  id: string;
  title: string;
  exchangeDate: string | null;
  drawDate?: string | null;
  timezone?: string;
  revealed?: boolean;
  budget: string;
  drawing: boolean;
  joining: boolean;
  drawn: boolean;
  host: boolean;
  recipient: { id: string; name: string } | null;
};
export type RoomMember = { id: string; name: string; status: "pending" | "approved" | "declined"; host: boolean };
