-- shiel-bot: who is notified about what. Keyed by the Discord id, not by a user of the site: people subscribe
-- through the bot without ever signing in. Not exposed through PostgREST.
create schema shiel;

create table shiel.subscriber (
  discord_id     text primary key,
  notify_coupons boolean not null default false,
  notify_queue   boolean not null default false,
  created_at     timestamptz not null default now()
);

create table shiel.item (
  discord_id text not null references shiel.subscriber on delete cascade,
  item_id    integer not null,
  level      smallint not null,
  primary key (discord_id, item_id, level)
);
create index on shiel.item (item_id, level);

-- What the bot saw last: the registration queue and the coupons. The bot writes it, the site shows it.
create table shiel.snapshot (
  name       text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now()
);
