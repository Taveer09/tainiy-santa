export const DEMO_ROOMS_STAGES = [
  "create", "join", "wishlist", "draw", "recipient", "gifts", "chat", "delivery", "guess", "reveal", "thanks",
] as const;

type ChatMessage = { kind: "mine" | "santa"; text: string };
type DemoCycle = [number, number, number];
export type DemoRoom = {
  step: number; group: string; guests: number; wish: string; cycle: DemoCycle | null;
  gift: number | null; chat: ChatMessage[]; bought: boolean; received: boolean;
  guess: number | null; revealed: boolean; thanks: string;
};

export const initialDemo: DemoRoom = {
  step: 0, group: "", guests: 0, wish: "", cycle: null, gift: null, chat: [],
  bought: false, received: false, guess: null, revealed: false, thanks: "",
};

export const demoGifts = [{ id: 1, price: 2400 }, { id: 2, price: 3300 }, { id: 3, price: 4200 }];
export const demoBudget = 5000;

export type DemoAction =
  | { type: "create"; title: string } | { type: "addGuest" } | { type: "wishlist"; text: string }
  | { type: "draw"; reverse: boolean } | { type: "openRecipient" } | { type: "selectGift"; id: number }
  | { type: "chat"; text: string; response: string } | { type: "buy" } | { type: "receive" }
  | { type: "guess"; guest: number } | { type: "reveal" } | { type: "thanks"; text: string }
  | { type: "reset" };

export function demoReducer(state: DemoRoom, action: DemoAction): DemoRoom {
  const step = DEMO_ROOMS_STAGES[state.step];
  switch (action.type) {
    case "create": return step === "create" && action.title.trim()
      ? { ...state, step: state.step + 1, group: action.title.trim().slice(0, 70) } : state;
    case "addGuest": {
      if (step !== "join" || state.guests >= 2) return state;
      const guests = state.guests + 1;
      return { ...state, guests, step: guests === 2 ? state.step + 1 : state.step };
    }
    case "wishlist": return step === "wishlist" && action.text.trim()
      ? { ...state, wish: action.text.trim().slice(0, 120), step: state.step + 1 } : state;
    case "draw": return step === "draw" && state.guests === 2
      ? { ...state, cycle: action.reverse ? [0, 2, 1] : [0, 1, 2], step: state.step + 1 } : state;
    case "openRecipient": return step === "recipient" && state.cycle ? { ...state, step: state.step + 1 } : state;
    case "selectGift": return step === "gifts" && demoGifts.some(gift => gift.id === action.id && gift.price <= demoBudget)
      ? { ...state, gift: action.id, step: state.step + 1 } : state;
    case "chat": return step === "chat" && action.text.trim() && action.response.trim()
      ? { ...state, chat: [{ kind: "mine", text: action.text.trim().slice(0, 500) }, { kind: "santa", text: action.response }], step: state.step + 1 } : state;
    case "buy": return step === "delivery" && !!state.gift ? { ...state, bought: true } : state;
    case "receive": return step === "delivery" && state.bought ? { ...state, received: true, step: state.step + 1 } : state;
    case "guess": return step === "guess" && (action.guest === 1 || action.guest === 2)
      ? { ...state, guess: action.guest, step: state.step + 1 } : state;
    case "reveal": return step === "reveal" && state.guess !== null ? { ...state, revealed: true, step: state.step + 1 } : state;
    case "thanks": return step === "thanks" && state.revealed && action.text.trim()
      ? { ...state, thanks: action.text.trim().slice(0, 500) } : state;
    case "reset": return initialDemo;
  }
}
