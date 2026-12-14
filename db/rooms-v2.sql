-- Apply once to the rooms database AFTER rooms.sql (not the separate class database).
-- Additive and re-runnable. Preserve existing draws, sessions, wishlists and private correspondence.
begin;
alter table game.rooms
  add column if not exists timezone text not null default 'Asia/Almaty',
  add column if not exists draw_date date,
  add column if not exists revealed_at timestamptz;
alter table game.draw
  add column if not exists bought_at timestamptz,
  add column if not exists shipped_at timestamptz,
  add column if not exists received_at timestamptz,
  add column if not exists thanks_text text,
  add column if not exists thanks_photo bytea;
create table if not exists game.guesses (
  room uuid not null,
  member uuid not null,
  guessed uuid not null,
  primary key (room,member),
  check (member <> guessed),
  foreign key (room,member) references game.members(room,id) on delete cascade,
  foreign key (room,guessed) references game.members(room,id) on delete cascade
);
alter table game.threads add column if not exists is_exchange boolean not null default false;
create unique index if not exists game_threads_one_exchange on game.threads(room,sender) where is_exchange;

-- The previous recovery links could be minted by the organizer. Old unredeemed links for
-- non-hosts are therefore provisional until approved by the actual member on a trusted device.
alter table game.recovery add column if not exists self_issued boolean not null default false;
-- Keep unapproved devices OUT of game.sessions, even if an older frontend is rolled back.
create table if not exists game.pending_access (
  hash text primary key,
  room uuid not null,
  member uuid not null,
  approval_hash text not null,
  expires timestamptz not null,
  unique (room,member,approval_hash),
  foreign key (room,member) references game.members(room,id) on delete cascade
);
create index if not exists game_pending_expiry on game.pending_access(expires);
create table if not exists game.ai_leases (
  actor_hash text primary key,
  ticket uuid not null,
  expires timestamptz not null
);
revoke all on game.guesses, game.ai_leases, game.pending_access from public;
-- The operator should grant SELECT, INSERT, UPDATE, DELETE on the above three new tables
-- to the restricted rooms role only. Do not grant the class role access to this schema.
commit;
