-- The arena of a match, the heavy part of a replay (movement and resources over time) and what the
-- collector wants the admins to know.

-- The centre of the arena in game coordinates; null when the replay does not tell.
alter table private.match
  add column arena_x real,
  add column arena_z real;

-- Replays waiting for the heavy parsing, taken by the replay workers.
create table private.replay_job (
  match_id   bigint primary key references private.match on delete cascade,
  status     text not null default 'pending' check (status in ('pending', 'done', 'failed', 'expired')),
  attempts   int not null default 0,
  retry_at   timestamptz not null default now(),
  path       text, -- the saved file; without one it is downloaded again
  error      text,
  manual     boolean not null default false, -- asked for by a person: taken first
  updated_at timestamptz not null default now()
);
create index on private.replay_job (status, retry_at);

-- Removed after TRACK_KEEP_MONTHS, together with the skills of the match.
create table private.match_track (
  match_id bigint primary key references private.match on delete cascade,
  data     jsonb not null
);

-- Uses of the skills statistics are made of; the track has every skill.
create table private.skill_use (
  match_id  bigint not null references private.match on delete cascade,
  player_id bigint not null references private.player,
  skill_id  int not null,
  at_ms     int not null
);
create index on private.skill_use (match_id);

-- Sent to the admins by the bot, once per key.
create table private.alert (
  key            text primary key,
  message        text not null,
  parser_version int not null,
  created_at     timestamptz not null default now(),
  sent_at        timestamptz
);

create or replace view api.matches as
select m.id as match_id, r.code as region, m.record_no, s.name as season, f.status,
       m.played_at, m.play_time_s, m.duration_ms, m.game_version, m.download_url,
       m.score_team0, m.score_team1, m.winner_team, m.arena_x, m.arena_z,
       exists (select from private.match_track t where t.match_id = m.id) as has_track
from private.match m
join private.region r on r.id = m.region_id
join private.match_fetch f on f.match_id = m.id
left join private.season s on s.region_id = m.region_id and s.period @> m.played_at
where exists (select from private.participation p where p.match_id = m.id);

create view api.match_tracks as
select match_id, data from private.match_track;

grant select on api.match_tracks to web_anon;
