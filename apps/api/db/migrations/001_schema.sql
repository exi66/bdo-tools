-- Third normal form. Tables live in "private" and are written by the collector only.
-- Anything that can be derived (win rate, season, killer's team) is computed in views. The score of a
-- match is the exception: it is stored when the replay is parsed, because almost every view needs it.

create schema private;
create extension if not exists btree_gist;

-- ---------------------------------------------------------------- reference data

create table private.region (
  id        smallint generated always as identity primary key,
  code      text not null unique,
  ranked_at timestamptz -- when the rank list was last read
);

-- How a season is played. A table rather than a fixed list: the game may add types (such as playing
-- in one's own gear), and that must not need a schema change.
create table private.season_type (code text primary key);
insert into private.season_type (code) values ('group'), ('solo');

-- Filled by the instance owner. A match or standing belongs to the season whose period contains its time.
create table private.season (
  id        int generated always as identity primary key,
  region_id smallint not null references private.region,
  name      text not null,
  type      text not null references private.season_type,
  period    tstzrange not null check (not isempty(period)),
  unique (region_id, name),
  exclude using gist (region_id with =, period with &&)
);

-- ---------------------------------------------------------------- people

-- Identified by the game's account id; the family name can change.
create table private.player (
  id        bigint generated always as identity primary key,
  region_id smallint not null references private.region,
  user_no   bigint not null,
  nickname  text not null,
  unique (region_id, user_no)
);
create index on private.player (region_id, nickname);

create table private.guild (
  id        bigint generated always as identity primary key,
  region_id smallint not null references private.region,
  name      text not null,
  unique (region_id, name)
);

create table private.character (
  id        bigint generated always as identity primary key,
  player_id bigint not null references private.player,
  name      text not null,
  unique (player_id, name),
  unique (id, player_id)
);

-- ---------------------------------------------------------------- matches

create table private.match (
  id           bigint generated always as identity primary key,
  region_id    smallint not null references private.region,
  record_no    bigint not null,
  download_url text,
  played_at    timestamptz, -- upload time of the replay on the CDN
  play_time_s  int,
  duration_ms  int,
  game_version int,
  -- Rounds won by each team; null until the replay is parsed.
  score_team0  smallint,
  score_team1  smallint,
  winner_team  smallint generated always as
               (case when score_team0 > score_team1 then 0 when score_team1 > score_team0 then 1 end) stored,
  unique (region_id, record_no)
);
create index on private.match (region_id, played_at desc);

-- Collector bookkeeping, separate from what happened in the match.
create table private.match_fetch (
  match_id         bigint primary key references private.match on delete cascade,
  source_player_id bigint not null references private.player,
  status           text not null default 'pending'
                   check (status in ('pending', 'detailed', 'parsed', 'unavailable', 'expired', 'failed')),
  attempts         int not null default 0,
  discovered_at    timestamptz not null default now(),
  retry_at         timestamptz not null default now(),
  api_response     jsonb, -- the answer as received
  replay_path      text,
  parser_version   int,
  warnings         text[] not null default '{}',
  error            text
);
create index on private.match_fetch (status, retry_at);

create table private.participation (
  match_id     bigint not null references private.match on delete cascade,
  player_id    bigint not null references private.player,
  team         smallint not null check (team in (0, 1)),
  class_id     int not null, -- the game's code; names are up to the client
  skill_branch smallint not null,
  -- The game's final totals: the source of truth for statistics. The kill log is only a supplement.
  kills        int not null,
  deaths       int not null,
  cc_applied   int not null,
  damage_done  int not null,
  damage_taken int not null,
  recovery     int not null,
  rating       int,
  class_rank   int,
  character_id bigint,
  guild_id     bigint references private.guild,
  primary key (match_id, player_id),
  foreign key (character_id, player_id) references private.character (id, player_id)
);
create index on private.participation (player_id);

-- The game tells the rating change only to the player whose matches are requested. A row here means it
-- is known what the game answers for this player: "change" is null if it did not tell. Apart from
-- "participation", so that parsing a replay again keeps it.
create table private.rating_change (
  match_id  bigint not null references private.match on delete cascade,
  player_id bigint not null references private.player,
  change    int,
  primary key (match_id, player_id)
);

create table private.round (
  match_id    bigint not null references private.match on delete cascade,
  number      smallint not null,
  winner_team smallint check (winner_team in (0, 1)),
  start_ms    int, -- from the timeline, which may be unreadable
  end_ms      int,
  primary key (match_id, number)
);

create table private.kill (
  match_id     bigint not null,
  seq          smallint not null,
  round_number smallint,
  at_ms        int not null,
  killer_id    bigint not null,
  victim_id    bigint not null,
  code         bigint not null,
  primary key (match_id, seq),
  foreign key (match_id, round_number) references private.round on delete cascade,
  foreign key (match_id, killer_id) references private.participation on delete cascade,
  foreign key (match_id, victim_id) references private.participation on delete cascade
);
create index on private.kill (match_id, killer_id);

-- ---------------------------------------------------------------- official rank list

-- The list repeats the account's place and results for every class of a player, so they are kept
-- apart from the classes. Both keep history: one row per period during which nothing changed, with
-- valid_to null while it lasts. A player is on the list now while they have an open "rank" row.
create table private.rank (
  player_id  bigint not null references private.player,
  valid_from timestamptz not null,
  valid_to   timestamptz,
  place      int not null,
  wins       int not null,
  draws      int not null,
  losses     int not null,
  primary key (player_id, valid_from)
);
create unique index on private.rank (player_id) where valid_to is null;

create table private.player_class (
  player_id    bigint not null references private.player,
  class_id     int not null, -- the game's code; names are up to the client
  skill_branch smallint not null,
  valid_from   timestamptz not null,
  valid_to     timestamptz,
  -- How many matches the list names for this class and the newest of them: only these say which
  -- classes a player plays most. Kept current, not history.
  records      int not null default 0,
  last_record  bigint not null default 0,
  primary key (player_id, class_id, skill_branch, valid_from)
);
create unique index on private.player_class (player_id, class_id, skill_branch) where valid_to is null;
