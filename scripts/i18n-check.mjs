import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import path from "node:path";
import { createScanner, LanguageVariant, SyntaxKind as T } from "typescript/unstable/ast";

const groups = [
  ["src/app/demo/playground.tsx", "words"],
  ["src/app/postal-home.tsx", "POST_COPY"],
  ["src/app/postal-sound.tsx", "POSTAL_AUDIO_COPY"],
  ["src/app/rooms/reveal-theatre.tsx", "REVEAL_THEATRE_COPY"],
  ["src/app/gift/copy.ts", "labels"],
  ["src/app/locale.tsx", "LABELS"],
  ["src/app/market/market-comparison.tsx", "strings"],
  ["src/app/market/product-preview.tsx", "copy"],
  ["src/app/rooms/exchange.tsx", "dictionary"],
  ["src/app/rooms/invite-qr.tsx", "COPY"],
  ["src/app/rooms/lobby-copy.ts", "LOBBY_COPY"],
  ["src/app/rooms/recovery.tsx", "copy"],
  ["src/app/rooms/room-calendar.tsx", "COPY"],
  ["src/app/rooms/story-card.tsx", "COPY"],
  ["src/app/rooms/[id]/room-entry.tsx", "leaveFirst"],
  ["src/app/rooms/[id]/room-entry.tsx", "useSaved"],
  ["src/product/board-copy.ts", "BOARD_COPY"],
  ["src/product/dashboard-copy.ts", "DASHBOARD_COPY"],
  ["src/product/postal-writing-copy.ts", "POSTAL_WRITING_COPY"],
  ["src/product/room-copy.ts", "ROOM_COPY", ["ru"]],
  ["src/product/shell-copy.ts", "SHELL_COPY"],
  ["src/product/story-card.ts", "WORDS"],
];

const locales = ["en", "kk", "ru"];
const project = path.resolve(process.argv[2] ?? ".");

function dictionary(source, variable, refs, filename) {
  const prefix = new RegExp("^\\s*(?:export\\s+)?const\\s+" + variable + "(?=[:\\s])[^=\\n]*=\\s*(?=\\{)", "m");
  const start = prefix.exec(source);
  assert(start, `${filename}: literal dictionary ${variable} not found`);
  const scanner = createScanner(true, LanguageVariant.Standard, source, start.index + start[0].length);
  let next = scanner.scan();
  const consume = type => {
    assert.equal(next, type, `${filename}:${variable} unexpected ${T[next]} (${scanner.getTokenText()})`);
    const text = scanner.getTokenValue();
    next = scanner.scan();
    return text;
  };
  function value() {
    if (next === T.StringLiteral || next === T.NoSubstitutionTemplateLiteral) return consume(next);
    if (next === T.OpenBracketToken) {
      consume(T.OpenBracketToken);
      const list = [];
      while (next !== T.CloseBracketToken) {
        list.push(value());
        if (next === T.CommaToken) consume(T.CommaToken);
        else break;
      }
      consume(T.CloseBracketToken);
      return list;
    }
    consume(T.OpenBraceToken);
    const result = Object.create(null);
    while (next !== T.CloseBraceToken) {
      assert(next === T.Identifier || next === T.StringLiteral || /^(?:[a-z_$][\w$]*)$/i.test(scanner.getTokenText()),
        `${filename}:${variable} expected a plain label key`);
      const key = consume(next);
      assert(!Object.hasOwn(result, key), `${filename}:${variable} duplicate ${key}`);
      if (next === T.ColonToken) {
        consume(T.ColonToken);
        result[key] = value();
      } else {
        assert(Object.hasOwn(refs, key), `${filename}:${variable} unknown shorthand ${key}`);
        result[key] = refs[key];
      }
      if (next === T.CommaToken) consume(T.CommaToken);
      else break;
    }
    consume(T.CloseBraceToken);
    return result;
  }
  return value();
}

function leafPaths(tree, key = "") {
  if (typeof tree === "string") {
    assert(tree.trim() && !/^\s*(TODO|FIXME|TBD)\s*$/i.test(tree), `empty/placeholder text at ${key}`);
    const placeholders = Array.from(tree.matchAll(/\{([A-Za-z_][\w]*)\}/g), m => m[1]).sort();
    return [key + " → " + placeholders.join(",")];
  }
  const children = Object.entries(tree);
  assert(children.length, `empty translation block at ${key}`);
  return children.flatMap(([name, value]) => leafPaths(value, key + (Array.isArray(tree) ? `[${name}]` : "." + name))).sort();
}

let totalKeys = 0;
for (const [file, name, aliasNames = []] of groups) {
  const source = readFileSync(path.join(project, file), "utf8");
  const refs = Object.fromEntries(aliasNames.map(alias => [alias, dictionary(source, alias, {}, file)]));
  const strings = dictionary(source, name, refs, file);
  const title = file + ":" + name;
  assert.deepEqual(Object.keys(strings).sort(), locales, `${title}: language set`);
  const ru = leafPaths(strings.ru);
  for (const code of ["kk", "en"]) assert.deepEqual(leafPaths(strings[code]), ru, `${title}: ${code}/ru translated key and array parity`);
  totalKeys += ru.length;
}
console.log(`Checked ${totalKeys} keys in ${groups.length} runtime dictionaries × 3 locales (RU/KK/EN).`);
