import type { Money } from "./budget";

export type Locale = "ru" | "kk" | "en";
export type Region = "KZ" | "RU" | "US" | "EU" | "other";
type Origin = "interest" | "letter" | "general";
export type Idea = { id: string; title: string; source: Origin };
type Topic = keyof typeof cues;
export type Candidate = Idea & { topic: Topic; term: string };
export type GiftProfile = {
  items: { title: string; note?: string }[];
  avoid: string;
  surprise: boolean;
};
const cues = {
  paper: /блокнот|дәптер|notebook|канцеляр|писать|жазу|stationery|бумаг|қағаз|paper|күнделік|тетрад|ручк|дневник|planner/u,
  books: /книг|книж|заклад|читать|чтени|кітап|оқы|reading|book|reader|әдебиет|роман/u,
  art: /рисов|рису|скетч|худож|краск|сурет|бояу|paint|\bart\b|draw|sketch|цветн.*карандаш|қылқалам/u,
  tea: /ча[йеяю]|чашк|кружк|кофе|шай|коф[еә]|кесе|mug|coffee|\btea\b|какао|термо/u,
  hiking: /поход|туризм|прогул|природ|путешеств|саяхат|табиғат|серуен|hiking|camping|travel|outdoor|рюкзак/u,
  games: /настол|игр|карт(?:ы|очки)|головолом|пазл|ойын|жұмбақ|құрастыр|game|puzzle|chess|шахмат/u,
  music: /музык|гитар|слуша|ән|домбыра|music|guitar|song|укулеле|құлаққап|наушник|headphone/u,
  plant: /растен|цвет(?:ы|ок|оч)|кактус|садов|гүл|өсімдік|бағбан|plant|flower|garden/u,
  sport: /спорт|футбол|зарядк|бег|бассейн|жүгі|жүзу|жаттығу|sport|football|basketball|cycling|fitness|running/u,
  tech: /гаджет|техник|телефон|кабел|ноутбук|компьютер|сым|тінтуір|cable|phone|computer|laptop|tech|gadget/u,
  crafts: /рукодел|вязан|шить|бисер|қолөнер|тоқу|тігу|craft|knit|sewing|bead/u,
  kitchen: /готови|готовлю|кулин|выпеч|кухн|рецепт|ас үй|пісір|аспаз|тамақ|baking|kitchen|cook|recipe/u,
  home: /уют|декор|свеч|үйге|жайлы|шырақ|cozy|cosy|candle|decor|плед/u,
  photo: /фото|камера|суретке түс|photo|camera|album|альбом/u,
};
const names = Object.keys(cues) as Topic[];
const fold = (s: string) => s.normalize("NFKC").toLowerCase().replaceAll("ё", "е");
const topicsOf = (s: string) => names.filter(k => cues[k].test(fold(s)));
const tokens = (s: string) => fold(s).match(/[\p{L}\p{N}]{3,}/gu) ?? [];

// A locally authored set of ideas, not a merchant catalogue. Tiers influence rank; they are not quotes.
type Entry = [id: string, topic: Topic, scale: 0|1|2, ru: string, kk: string, en: string];
const shelf: Entry[] = [
  ["days","paper",0,"Блокнот для одной строчки в день","Күніне бір жол жазатын дәптер","One-line-a-day journal"],
  ["ribbon","books",0,"Закладка с вышитой лентой","Кестелі бауы бар бетбелгі","Embroidered ribbon bookmark"],
  ["tiles","games",0,"Карманная головоломка","Қалтаға сыятын басқатырғыш","Pocket puzzle"],
  ["holder","tech",0,"Держатель для провода на стол","Үстелге арналған сым ұстағыш","Desk cable clip"],
  ["print","photo",0,"Набор рамок для мини-фото","Шағын фотосуреттерге арналған жақтаулар","Mini photo frames"],
  ["mat","tea",0,"Подставка под чашку из пробки","Кесеге арналған тығын тұғыр","Cork coaster"],
  ["cards","art",0,"Открытки для акварельных зарисовок","Акварельге арналған ашықхаттар","Watercolour postcards"],
  ["sleeve","books",1,"Мягкая обложка для книги","Жұмсақ кітапқап","Padded book sleeve"],
  ["clip","books",2,"Лампа для чтения с зажимом","Қыстырғышы бар кітап шамы","Clip-on reading light"],
  ["dots","paper",1,"Планер с точечной разметкой","Нүктелі жоспарлау дәптері","Dot-grid planner"],
  ["pens","paper",2,"Набор капиллярных ручек","Жіңішке ұшты қаламдар жиынтығы","Fineliner set"],
  ["brush","art",1,"Кисть с резервуаром для воды","Су құятын қылқалам","Refillable water brush"],
  ["paints","art",2,"Дорожная акварельная палитра","Жолға арналған акварель палитрасы","Travel watercolour palette"],
  ["sieve","tea",1,"Ситечко для листового чая","Жапырақты шайға арналған сүзгі","Loose-leaf tea infuser"],
  ["thermos","tea",2,"Термокружка с крышкой","Қақпағы бар термокесе","Insulated travel mug"],
  ["map","hiking",0,"Карта для отметок путешествий","Сапарларды белгілейтін карта","Travel pin map"],
  ["pack","hiking",1,"Непромокаемый чехол на рюкзак","Рюкзакқа арналған су өтпейтін тыс","Backpack rain cover"],
  ["lamp","hiking",2,"Налобный фонарик для походов","Жорыққа арналған маңдайшам","Hiking headlamp"],
  ["quiz","games",1,"Карточная викторина для компании","Достарға арналған сұрақ-жауап ойыны","Party trivia deck"],
  ["chess","games",2,"Магнитные дорожные шахматы","Магнитті жол шахматы","Magnetic travel chess"],
  ["sheet","music",0,"Тетрадь для нот","Нота дәптері","Music manuscript notebook"],
  ["pick","music",1,"Медиаторы в металлическом футляре","Металл қораптағы медиаторлар","Guitar picks in a metal tin"],
  ["stand","music",2,"Подставка для наушников","Құлаққапқа арналған тұғыр","Headphone stand"],
  ["tags","plant",0,"Таблички для комнатных растений","Бөлме өсімдіктеріне арналған белгілер","Houseplant markers"],
  ["pot","plant",1,"Керамическое кашпо для суккулента","Суккулентке арналған қыш құмыра","Ceramic succulent pot"],
  ["spray","plant",2,"Стеклянный опрыскиватель для цветов","Гүлге арналған шыны бүріккіш","Glass plant mister"],
  ["reflector","sport",0,"Светоотражающая лента для пробежек","Жүгіруге арналған жарық шағылыстыратын таспа","Reflective running band"],
  ["towel","sport",1,"Компактное спортивное полотенце","Шағын спорттық сүлгі","Compact sports towel"],
  ["ball","sport",2,"Мяч для футбола","Футбол добы","Football"],
  ["phone","tech",1,"Складная подставка для телефона","Жиналмалы телефон тұғыры","Folding phone stand"],
  ["pouch","tech",2,"Дорожный органайзер для кабелей","Сымдарға арналған жол сөмкесі","Travel cable organiser"],
  ["stitch","crafts",0,"Маркеры для вязания","Тоқуға арналған белгілер","Knitting stitch markers"],
  ["beads","crafts",1,"Коробочка с отделениями для бисера","Бисерге арналған бөліктері бар қорап","Bead organiser"],
  ["hoop","crafts",2,"Набор для вышивки в пяльцах","Кергішпен кесте тігу жиынтығы","Embroidery hoop kit"],
  ["recipe","kitchen",0,"Карточки для семейных рецептов","Отбасылық рецепттерге арналған карточкалар","Family recipe cards"],
  ["bake","kitchen",1,"Формочки для зимнего печенья","Қысқы печенье қалыптары","Winter cookie cutters"],
  ["scale","kitchen",2,"Кухонные весы для выпечки","Пісіруге арналған ас үй таразысы","Baking scales"],
  ["star","home",0,"Бумажная звезда для окна","Терезеге арналған қағаз жұлдыз","Paper window star"],
  ["tray","home",1,"Блюдце для ключей","Кілт салатын табақша","Small key tray"],
  ["throw","home",2,"Мягкий плед для кресла","Креслоға арналған жұмсақ жамылғы","Soft armchair throw"],
  ["album","photo",1,"Альбом для моментальных снимков","Лезде басылған фотоларға арналған альбом","Instant photo album"],
  ["tripod","photo",2,"Настольный штатив для телефона","Телефонға арналған үстел штативі","Tabletop phone tripod"],
];

export function spendingBand(limit: Money | null) {
  if (!limit) return 0;
  const [small, large] = { KZT:[300000,1200000], RUB:[50000,200000], USD:[700,2500], EUR:[600,2200] }[limit.currency];
  return limit.minor < small ? 0 : limit.minor < large ? 1 : 2;
}

export function localIdeas(
  profile: GiftProfile, locale: Locale, limit: Money | null,
  messages: readonly string[] = [], rejected: readonly string[] = [],
) {
  const wanted = new Map<Topic, number>();
  const blocked: string[] = [profile.avoid];
  const exact = profile.items.map(i => fold(i.title));
  for (const row of profile.items) for (const k of topicsOf(row.title + " " + (row.note ?? ""))) wanted.set(k, 4);
  for (const [turn, message] of messages.entries()) {
    for (const part of fold(message).split(/[,;.!?\n]|\s+(?:но|бірақ|but)\s+/u)) {
      if (/(?:^|\s)(?:не |нет |без |не\s*надо|исключ|уже есть|кроме |откаж|no |not |without |avoid |already |don't |exclude |емес|жоқ|бар |керек емес|ұнатпай|болмасын)/u.test(part)) blocked.push(part);
      else for (const k of topicsOf(part)) wanted.set(k, 8 + turn);
    }
  }
  const forbidden = new Set(topicsOf(blocked.join(" ")));
  const excludedTerms = new Set(tokens(blocked.join(" ")).filter(w => !["для","или","без","уже","есть","мен","керек","емес","the","and","with","for","without","not"].includes(w)));
  const denied = new Set(rejected);
  const bannedWords = (label: string) => tokens(label).some(word => excludedTerms.has(word));
  const disallowed = (label: string) => bannedWords(label) || topicsOf(label).some(k => forbidden.has(k));
  const tier = spendingBand(limit);
  const clustered = shelf.flatMap(([id, topic, scale, ru, kk, en], order) => {
    if (denied.has(id) || forbidden.has(topic) || scale > tier || disallowed(ru+" "+kk+" "+en)) return [];
    const priority = wanted.get(topic) ?? 0;
    const source: Origin = priority >= 8 ? "interest" : priority ? "letter" : "general";
    const title = { ru, kk, en }[locale];
    const direct = exact.some(t => [ru, kk, en].some(x => fold(x) === t));
    const score = priority * 20 + Number(direct) * 60 + Number(!priority && order < 7) * 5 +
      (profile.surprise && ["photo","crafts","art","games"].includes(topic) ? 3 : 0) + scale;
    return [{ id, topic, term:ru, source, title, score, order }];
  }).sort((a, b) => b.score - a.score || a.order - b.order);
  const seen = new Set<Topic>();
  const candidates: Candidate[] = [];
  for (const row of clustered) {
    if (seen.has(row.topic)) continue;
    seen.add(row.topic);
    candidates.push(row);
  }
  candidates.push(...clustered.filter(row => !candidates.includes(row)));
  const excludedVariants = shelf.filter(([id]) => denied.has(id)).flatMap(row => row.slice(3).map(s=>fold(String(s))));
  return {
    candidates: candidates.slice(0, 14),
    permits: (label: string) => !disallowed(label) && !excludedVariants.some(v => fold(label).includes(v)),
  };
}
