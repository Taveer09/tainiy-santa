import { randomInt } from "node:crypto";

// There are no exclusions in personal rooms. A cryptographic Fisher–Yates shuffle
// followed by connecting neighbours already gives a single uniform cycle in O(n).
// Keep two-person rooms working: reciprocity is unavoidable there.
export function makeRoomDraw(room: string, members: readonly string[]) {
  if (members.length < 2 || new Set(members).size !== members.length)
    throw new RangeError("Invalid draw roster");
  const ids = members.slice();
  for (let i = ids.length - 1; i > 0; i--) {
    const j = randomInt(i + 1);
    [ids[i], ids[j]] = [ids[j], ids[i]];
  }
  return ids.map((giver, i) => ({ room, giver, recipient: ids[(i + 1) % ids.length] }));
}
