-- Siege maps drawn by users. Not exposed through PostgREST: only the API reads and writes them.
create schema maps;

create table maps.map (
  id         text primary key,
  owner      text not null references auth."user" on delete cascade,
  title      text not null default '',
  -- "link": whoever has the id may look. Only the owner changes a map.
  visibility text not null default 'private' check (visibility in ('private', 'link')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index on maps.map (owner);

create table maps.object (
  id         text primary key,
  map_id     text not null references maps.map on delete cascade,
  -- The order of creation is the order drawings lie on each other.
  seq        bigint generated always as identity,
  kind       text not null check (kind in ('marker', 'drawing')),
  data       jsonb not null,
  title      text not null default '',
  body       text not null default '',
  updated_at timestamptz not null default now()
);
create index on maps.object (map_id);

-- Screenshots of markers. The id is the client's own, the same as in its map files.
create table maps.image (
  object_id text not null references maps.object on delete cascade,
  id        text not null,
  type      text not null,
  bytes     bytea not null,
  primary key (object_id, id)
);
