import type { ProductLocale } from "./locale";

export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;

export type StoryCardFields = {
  groupName: string;
  revealedAt: string;
  timezone: string;
  me: { displayName: string };
  santa: { displayName: string };
  guess: "right" | "wrong" | "none";
};

const WORDS = {
  ru: {
    brand: "Тайный Санта", label: "Мой Тайный Санта", to: "Кому", happy: "С тёплыми пожеланиями!",
    right: "Я угадал(а)!", wrong: "Вот это сюрприз!", none: "Тайна раскрыта",
  },
  kk: {
    brand: "Құпия Санта", label: "Менің Құпия Сантам", to: "Кімге", happy: "Ақ тілектермен!",
    right: "Дұрыс таптым!", wrong: "Қандай тосынсый!", none: "Құпия ашылды",
  },
  en: {
    brand: "Secret Santa", label: "My Secret Santa", to: "To", happy: "Warm wishes!",
    right: "I guessed right!", wrong: "What a surprise!", none: "Mystery solved",
  },
};

function plain(value: string, limit: number): string {
  const clean = value.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, " ").replace(/\s+/gu, " ").trim();
  return Array.from(clean).slice(0, limit).join("");
}

/** Does not traverse or serialize the reveal response, only these display fields. */
export function storyCardText(data: StoryCardFields, locale: ProductLocale) {
  const words = WORDS[locale];
  return {
    brand: words.brand, label: words.label, greeting: words.happy, result: words[data.guess],
    from: plain(data.santa.displayName, 50),
    to: words.to + ": " + plain(data.me.displayName, 50),
    group: plain(data.groupName, 70),
  };
}

export function paintStoryCard(
  context: CanvasRenderingContext2D,
  text: ReturnType<typeof storyCardText>,
  style: { display: string; mono: string; hand: string; shell: string; paper: string; ink: string; wax: string; accent: string },
) {
  const { display, mono, hand } = style;
  context.fillStyle = style.shell;
  context.fillRect(0, 0, STORY_WIDTH, STORY_HEIGHT);
  context.strokeStyle = style.accent;
  context.lineWidth = 3;
  context.strokeRect(38, 38, 1004, 1844);
  context.fillStyle = style.paper;
  context.fillRect(78, 262, 924, 1410);
  context.fillStyle = style.ink;
  context.textBaseline = "middle";
  context.textAlign = "center";

  const print = (line: string, y: number, family: string, weight: number, maxFont: number, width = 820) => {
    let size = maxFont;
    context.font = weight + " " + size + "px " + family;
    while (context.measureText(line).width > width && size > 18) {
      size -= 2;
      context.font = weight + " " + size + "px " + family;
    }
    context.fillText(line, 540, y, width);
  };

  context.fillStyle = style.accent;
  print(text.brand, 154, display, 700, 88);
  context.fillStyle = style.ink;
  print(text.label, 520, mono, 600, 48);
  print(text.from, 710, hand, 700, 134, 760);
  print(text.to, 887, mono, 400, 46, 760);

  context.strokeStyle = style.wax;
  context.setLineDash([10, 15]);
  context.beginPath();
  context.moveTo(156, 984);
  context.lineTo(924, 984);
  context.stroke();
  context.setLineDash([]);

  context.fillStyle = style.wax;
  context.beginPath();
  context.arc(540, 1170, 94, 0, Math.PI * 2);
  context.fill();
  context.fillStyle = "#f9f4e9";
  print("✶", 1175, "serif", 400, 100);
  context.fillStyle = style.ink;
  print(text.result, 1374, display, 700, 73);
  print(text.greeting, 1532, hand, 700, 68);
  context.fillStyle = style.accent;
  print(text.group, 1767, mono, 500, 55);
}
