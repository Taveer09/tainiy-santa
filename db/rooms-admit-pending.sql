begin;

with locked_rooms as materialized (
  select r.id from game.rooms r
  where r.closed_at is null and r.drawn_at is null
    and exists (select 1 from game.members m where m.room = r.id and m.status = 'pending')
  order by r.id
  for update
), admitted as (
  update game.members m set status = 'approved'
  from locked_rooms r
  where m.room = r.id and m.status = 'pending'
  returning m.room, m.id
), initialized as (
  insert into game.wishlists (room, participant)
  select room, id from admitted
  on conflict do nothing
)
select count(*)::int as admitted from admitted;

commit;
