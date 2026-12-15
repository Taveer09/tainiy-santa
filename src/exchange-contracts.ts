/** The client only receives the projection of the session's two gift directions. */
export type StoryPayload = {
  groupName: string;
  revealedAt: string;
  timezone: string;
  me: { displayName: string };
  santa: { displayName: string };
  guess: "right" | "wrong" | "none";
};

export type ExchangeSide = "santa" | "recipient";
export type GiftStage = "pending" | "bought" | "shipped" | "received";
export type GiftView = { status: GiftStage; thanks: string | null; hasPhoto: boolean };
export type ExchangeView = {
  recipient: GiftView;
  santa: GiftView;
  guessedId: string | null;
  ready: boolean;
  timezone: string;
  totals?: { total: number; bought: number; shipped: number; received: number };
  reveal?: { chain: { from: string; to: string }[]; story: StoryPayload };
};

export type ChatView = {
  messages: { mine: boolean; body: string }[];
  older: boolean;
};
