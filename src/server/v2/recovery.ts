import type { roomsDatabase } from "../rooms-db";
import { hashToken, issueToken } from "../token";

type RoomsDb = ReturnType<typeof roomsDatabase>;

// Derive a short-lived display code from an opaque, server-generated session secret.
// It is not a login credential: approving it also requires the SAME member's independent full session.
export function approvalCode(secret: string) {
  return (Number.parseInt(hashToken("approve:" + secret).slice(0, 12), 16) % 100_000_000)
    .toString().padStart(8, "0");
}

export async function redeemRecovery(sql: RoomsDb, room: string, token: string, existingCookie?: string) {
  return sql.begin(async tx => {
    const [link] = await tx`
      select k.member, (k.self_issued or m.host) as trusted from game.recovery k
      join game.members m on m.room=k.room and m.id=k.member
      join game.rooms r on r.id=k.room
      where k.hash=${hashToken(token)} and k.room=${room} and k.used is null and k.expires>now()
        and m.status='approved' and r.closed_at is null
      for update of k
    `;
    if (!link) return null;
    // Never drop a working identity or consume someone else's link on a shared device.
    if (existingCookie) {
      const [current] = await tx`
        select member from game.sessions where room=${room} and hash=${hashToken(existingCookie)} and expires>now()
      `;
      if (current && current.member !== link.member) return { conflict: true } as const;
      if (current) link.trusted = true;
    }
    await tx`update game.recovery set used=now() where hash=${hashToken(token)}`;
    const session = issueToken();
    if (link.trusted) {
      await tx`
        insert into game.sessions(hash,room,member,expires)
        values(${hashToken(session)},${room},${link.member},now()+interval '90 days')
      `;
      return { session, data: {} };
    }
    const code = approvalCode(session);
    await tx`delete from game.pending_access where expires<=now()`;
    await tx`
      insert into game.pending_access(hash,room,member,approval_hash,expires)
      values(${hashToken(session)},${room},${link.member},${hashToken(code)},now()+interval '10 minutes')
    `;
    return { session, data: { approvalCode: code } };
  });
}

/** A host can NEVER issue one of these for somebody else, even before the draw. */
export async function issuePersonalRecovery(sql: RoomsDb, room: string, member: string) {
  const token = issueToken();
  await sql.begin(async tx => {
    await tx`select id from game.members where room=${room} and id=${member} for update`;
    await tx`update game.recovery set used=now() where room=${room} and member=${member} and self_issued and used is null`;
    await tx`insert into game.recovery(hash,room,member,expires,self_issued)
      values(${hashToken(token)},${room},${member},now()+interval '90 days',true)`;
  });
  return token;
}

export async function approveNewDevice(sql: RoomsDb, room: string, member: string, code: string) {
  const accepted = await sql`
    with approved as (
      delete from game.pending_access where room=${room} and member=${member}
        and approval_hash=${hashToken(code)} and expires>now() returning hash,room,member
    )
    insert into game.sessions(hash,room,member,expires)
    select hash,room,member,now()+interval '90 days' from approved returning 1
  `;
  return accepted.length === 1;
}
