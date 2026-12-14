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
  // Winter postmark. A fixed 154 × 31 pixel scene, without a network image,
  // participants' avatars or a cross-origin canvas dependency.
  const dot = (x: number, y: number, w: number, h: number, color: string) => {
    context.fillStyle = color;
    context.fillRect(78 + x * 6, 262 + y * 6, w * 6, h * 6);
  };
  const snow = "#f6f0d8", spruce = "#183f3e", light = "#ffd980";
  dot(0, 0, 154, 31, "#182e49");
  dot(0, 18, 154, 13, "#34526a");
  for (let i = 0; i < 74; i++) {
    dot((i * 73 + 7) % 154, (i * i * 3 + i) % 21, 1, 1, i % 3 ? "#7196af" : snow);
  }
  for (let i = -4; i <= 4; i++) {
    const w = Math.floor(Math.sqrt(20 - i * i));
    dot(118 - w, 8 + i, w * 2 + 1, 1, snow);
  }
  dot(0, 25, 154, 6, "#bad0db");
  dot(0, 28, 154, 3, snow);
  for (const x of [9, 25, 41, 58, 95, 104, 129, 144]) {
    const height = 14 + x % 12;
    for (let i = 0; i < height; i++) {
      const w = Math.floor(i / 4) + (i % 6 >> 1);
      dot(x - w, 27 - height + i, 2 * w + 1, 1, spruce);
      if (i % 6 <= 1) dot(x - w, 27 - height + i, 2 * w + 1, 1, snow);
      if (i % 3 === 2) dot(x - w + i % 5, 27 - height + i, 1, 1, i % 2 ? light : "#fb6a47");
    }
  }
  dot(63, 13, 28, 15, "#a33831");
  dot(83, 6, 4, 8, "#9b4134");
  for (let i = 0; i < 11; i++) {
    dot(76 - i, 5 + i, 2 + 2 * i, 1, "#c94d36");
    dot(74 - i, 5 + i, 3, 1, snow);
    dot(77 + i, 5 + i, 3, 1, snow);
  }
  dot(62, 14, 5, 2, snow);
  dot(87, 14, 5, 2, snow);
  dot(76, 11, 2, 2, light);
  dot(74, 18, 6, 10, spruce);
  for (const x of [66, 82]) {
    dot(x, 18, 6, 6, light);
    dot(x + 2, 18, 1, 6, "#995232");
    dot(x, 20, 6, 1, "#995232");
  }
  dot(75, 19, 4, 4, light);
  dot(71, 28, 12, 1, "#708ea2");
  dot(69, 29, 16, 1, "#97b4c0");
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
  print(text.label, 557, mono, 600, 48);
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
  context.strokeStyle = style.paper;
  context.beginPath();
  context.arc(540, 1170, 78, 0, Math.PI * 2);
  context.stroke();
  context.fillStyle = style.paper;
  print("✶", 1175, "serif", 400, 100);
  context.fillStyle = style.ink;
  print(text.result, 1374, display, 700, 73);
  print(text.greeting, 1532, hand, 700, 68);
  context.fillStyle = style.accent;
  print(text.group, 1767, mono, 500, 55);
}
