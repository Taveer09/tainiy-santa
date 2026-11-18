begin;
create schema if not exists game;
revoke all on schema game from public;
create table if not exists game.rooms (
  id uuid primary key default gen_random_uuid(),
  code text not null unique,
  title text not null,
  exchange_date date,
  budget text not null,
  drawing boolean not null,
  joining boolean not null default true,
  drawn_at timestamptz,
  closed_at timestamptz
);
create table if not exists game.members (
  id uuid primary key default gen_random_uuid(),
  room uuid not null references game.rooms on delete cascade,
  name text not null,
  host boolean not null default false,
  status text not null default 'pending' check (status in ('pending','approved','declined')),
  created_at timestamptz not null default now(),
  unique(room,id)
);
create unique index if not exists rooms_single_host on game.members(room) where host;
create table if not exists game.sessions (
  hash text primary key,
  room uuid not null,
  member uuid not null,
  expires timestamptz not null,
  foreign key (room,member) references game.members(room,id) on delete cascade
);
create table if not exists game.push_subscriptions (
  scope text not null,
  endpoint text not null,
  session_hash text not null references game.sessions on delete cascade,
  p256dh text not null,
  auth text not null,
  primary key (scope, endpoint)
);
create table if not exists game.recovery (
  hash text primary key,
  room uuid not null,
  member uuid not null,
  expires timestamptz not null,
  used timestamptz,
  foreign key (room,member) references game.members(room,id) on delete cascade
);
create table if not exists game.wishlists (
  room uuid not null,
  participant uuid primary key,
  items jsonb not null default '[]',
  avoid text not null default '',
  surprise boolean not null default false,
  version integer not null default 0,
  updated timestamptz,
  foreign key (room,participant) references game.members(room,id) on delete cascade
);
create table if not exists game.threads (
  id uuid primary key default gen_random_uuid(),
  room uuid not null,
  sender uuid not null,
  recipient uuid not null,
  request uuid not null,
  created timestamptz not null default now(),
  check (sender <> recipient),
  foreign key (room,sender) references game.members(room,id) on delete cascade,
  foreign key (room,recipient) references game.members(room,id) on delete cascade,
  unique(room,id),
  unique(room,sender,request)
);
create table if not exists game.messages (
  id uuid primary key default gen_random_uuid(),
  room uuid not null,
  thread uuid not null,
  author uuid not null,
  request uuid not null,
  body text not null,
  created timestamptz not null default now(),
  foreign key (room,thread) references game.threads(room,id) on delete cascade,
  foreign key (room,author) references game.members(room,id) on delete cascade,
  unique(room,thread,author,request)
);
create table if not exists game.draw (
  room uuid not null,
  giver uuid not null,
  recipient uuid not null,
  primary key(room,giver),
  unique(room,recipient),
  check(giver <> recipient),
  foreign key (room,giver) references game.members(room,id) on delete cascade,
  foreign key (room,recipient) references game.members(room,id) on delete cascade
);
create table if not exists game.rate_limits (
  key text primary key,
  hits integer not null,
  expires timestamptz not null
);
commit;
