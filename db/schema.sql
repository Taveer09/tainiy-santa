begin;
create schema if not exists santa;
create table if not exists santa.event (id boolean primary key default true check (id), closed_at timestamptz);
insert into santa.event (id) values (true) on conflict do nothing;
create table if not exists santa.participants (id uuid primary key default gen_random_uuid(), name text not null);
create table if not exists santa.invites (hash text primary key, participant uuid not null references santa.participants on delete cascade, expires timestamptz not null, used timestamptz, revoked timestamptz);
create table if not exists santa.sessions (hash text primary key, participant uuid not null references santa.participants on delete cascade, expires timestamptz not null, revoked timestamptz);
create table if not exists santa.push_subscriptions (
  scope text not null,
  endpoint text not null,
  session_hash text not null references santa.sessions on delete cascade,
  p256dh text not null,
  auth text not null,
  primary key (scope, endpoint)
);
create table if not exists santa.wishlists (participant uuid primary key references santa.participants on delete cascade, items jsonb not null default '[]', avoid text not null default '', surprise boolean not null default false, version integer not null default 0, updated timestamptz);
create table if not exists santa.threads (id uuid primary key default gen_random_uuid(), sender uuid not null references santa.participants on delete cascade, recipient uuid not null references santa.participants on delete cascade, request uuid not null, created timestamptz not null default now(), check (sender <> recipient), unique(sender, request));
create table if not exists santa.messages (id uuid primary key default gen_random_uuid(), thread uuid not null references santa.threads on delete cascade, author uuid not null references santa.participants on delete cascade, request uuid not null, body text not null, created timestamptz not null default now(), unique(thread, author, request));
revoke all on schema santa from public;
commit;
