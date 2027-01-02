-- Replays a user asked not to be removed with the rest.
create table auth.favorite_replay (
  user_id    text not null references auth."user" on delete cascade,
  match_id   bigint not null references private.match on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, match_id)
);
create index on auth.favorite_replay (match_id);
