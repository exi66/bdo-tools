-- Everything PostgREST exposes. Views run with the owner's rights, so the
-- anonymous role needs no access to the "private" schema.

create schema api;

create view api.seasons as
select r.code as region, s.name as season, lower(s.period) as starts_at, upper(s.period) as ends_at, s.type
from private.season s
join private.region r on r.id = s.region_id;

-- Matches with a parsed replay, with the season derived.
create view api.matches as
select m.id as match_id, r.code as region, m.record_no, s.name as season, f.status,
       m.played_at, m.play_time_s, m.duration_ms, m.game_version, m.download_url,
       m.score_team0, m.score_team1, m.winner_team
from private.match m
join private.region r on r.id = m.region_id
join private.match_fetch f on f.match_id = m.id
left join private.season s on s.region_id = m.region_id and s.period @> m.played_at
where exists (select from private.participation p where p.match_id = m.id);

create view api.match_players as
select m.match_id, m.region, m.record_no, m.season, m.played_at,
       pl.user_no, pl.nickname, p.team, p.team = m.winner_team as won,
       p.class_id, p.skill_branch,
       p.kills, p.deaths, p.cc_applied, p.damage_done, p.damage_taken, p.recovery,
       p.rating, p.class_rank, rc.change as rating_change,
       ch.name as character_name, g.name as guild_name
from private.participation p
join api.matches m on m.match_id = p.match_id
left join private.rating_change rc on rc.match_id = p.match_id and rc.player_id = p.player_id
join private.player pl on pl.id = p.player_id
left join private.character ch on ch.id = p.character_id
left join private.guild g on g.id = p.guild_id;

-- Who gained and lost what in a match. "rating" is before it; "rating_change" is null when the game
-- has not told it: it does so per player, and only those on the rank list are asked.
create view api.rating_changes as
select match_id, region, record_no, played_at, user_no, nickname, team, won, rating, rating_change
from api.match_players;

create view api.rounds as
select match_id, number as round, winner_team, start_ms, end_ms from private.round;

create view api.kills as
select k.match_id, k.seq, k.round_number as round, k.at_ms,
       a.user_no as killer_user_no, b.user_no as victim_user_no, a.nickname as killer, b.nickname as victim, p.team as killer_team, k.code
from private.kill k
join private.player a on a.id = k.killer_id
join private.player b on b.id = k.victim_id
join private.participation p on p.match_id = k.match_id and p.player_id = k.killer_id;

-- The history of places and results.
create view api.standings as
select r.code as region, s.name as season, pl.nickname, pl.user_no, k.place, k.wins, k.draws, k.losses,
       round(100.0 * k.wins / nullif(k.wins + k.draws + k.losses, 0), 2) as win_rate,
       k.valid_from, k.valid_to
from private.rank k
join private.player pl on pl.id = k.player_id
join private.region r on r.id = pl.region_id
left join private.season s on s.region_id = r.id and s.period @> k.valid_from;

-- Which classes the list named for a player, and when.
create view api.player_classes as
select r.code as region, pl.nickname, pl.user_no, c.class_id, c.skill_branch, c.records, c.valid_from, c.valid_to
from private.player_class c
join private.player pl on pl.id = c.player_id
join private.region r on r.id = pl.region_id;

-- Totals over collected matches, not over the whole season.
-- One row per player, as in the game: its rank list repeats the account's place and results for every
-- class. Points, recent battles and per-class results are not in it, so they come from collected
-- matches. The subqueries are in the column list, so that only the rows of a page pay for them.
-- The live list ("current") and, for every season that is over, the list as it was when it ended.
create view api.leaderboard as
select r.code as region, x.season, x.current, pl.nickname, pl.user_no, x.place, x.wins, x.draws, x.losses,
       round(100.0 * x.wins / nullif(x.wins + x.draws + x.losses, 0), 2) as win_rate,
       x.since,
       array(select distinct c.class_id from private.player_class c
        where c.player_id = x.player_id
          and case when x.ended_at is null then c.valid_to is null
                   else c.valid_from < x.ended_at and (c.valid_to is null or c.valid_to >= x.ended_at) end) as class_ids,
       -- The replay holds the rating before the match; the change is added where the API told it.
       (select p.rating + coalesce(rc.change, 0)
        from private.participation p
        join private.match m on m.id = p.match_id
        left join private.rating_change rc on rc.match_id = p.match_id and rc.player_id = p.player_id
        where p.player_id = x.player_id and p.rating is not null
          -- Matches of the season of the row; the live list between seasons takes any.
          and (x.current and x.season is null or exists (
            select from private.season s
            where s.region_id = pl.region_id and s.name = x.season and s.period @> m.played_at))
        order by m.record_no desc limit 1) as rating,
       -- The last five, newest first. "won" is null for a draw.
       (select coalesce(jsonb_agg(jsonb_build_object('match_id', y.match_id, 'won', y.won) order by y.record_no desc), '[]')
        from (select m.match_id, m.won, m.record_no from api.match_players m
              where m.region = r.code and m.user_no = pl.user_no
                and (x.current and x.season is null or m.season = x.season)
              order by m.record_no desc limit 5) y) as recent,
       -- Most played first. Results cover collected matches only.
       (select coalesce(jsonb_agg(jsonb_build_object(
                 'class_id', t.class_id, 'skill_branch', t.skill_branch,
                 'wins', y.wins, 'draws', y.draws, 'losses', y.losses,
                 'kills', y.kills, 'deaths', y.deaths, 'recent', y.recent)
               order by t.records desc, t.last_record desc, t.class_id), '[]')
        from private.player_class t
        cross join lateral (
          select (count(*) filter (where z.won))::int as wins,
                 (count(*) filter (where z.won is null))::int as draws,
                 (count(*) filter (where not z.won))::int as losses,
                 coalesce(sum(z.kills), 0)::int as kills,
                 coalesce(sum(z.deaths), 0)::int as deaths,
                 coalesce(jsonb_agg(jsonb_build_object('match_id', z.match_id, 'won', z.won) order by z.record_no desc)
                          filter (where z.n <= 5), '[]') as recent
          from (select m.match_id, m.won, m.kills, m.deaths, m.record_no, row_number() over (order by m.record_no desc) as n
                from api.match_players m
                where m.region = r.code and m.user_no = pl.user_no
                  and (x.current and x.season is null or m.season = x.season)
                  and m.class_id = t.class_id and m.skill_branch = t.skill_branch) z
        ) y
        where t.player_id = x.player_id
          and case when x.ended_at is null then t.valid_to is null
                   else t.valid_from < x.ended_at and (t.valid_to is null or t.valid_to >= x.ended_at) end) as classes
from (
  select l.season, l.current, l.ended_at, k.player_id, k.place, k.wins, k.draws, k.losses, k.valid_from as since
  from (
    select r.id as region_id, s.name as season, true as current, null::timestamptz as ended_at
    from private.region r
    left join private.season s on s.region_id = r.id and s.period @> now()
    union all
    select region_id, name, false, upper(period) from private.season where upper(period) <= now()
  ) l
  join private.player p on p.region_id = l.region_id
  join private.rank k on k.player_id = p.id
    and case when l.ended_at is null then k.valid_to is null
             else k.valid_from < l.ended_at and (k.valid_to is null or k.valid_to >= l.ended_at) end
) x
join private.player pl on pl.id = x.player_id
join private.region r on r.id = pl.region_id;

create view api.players as
select region, season, user_no, nickname,
       count(*) as matches,
       count(*) filter (where won) as wins,
       count(*) filter (where not won) as losses,
       round(avg(kills), 2) as avg_kills,
       round(avg(deaths), 2) as avg_deaths,
       round(avg(cc_applied), 2) as avg_cc,
       round(avg(damage_done)) as avg_damage_done,
       round(avg(damage_taken)) as avg_damage_taken,
       round(avg(recovery)) as avg_recovery,
       (array_agg(rating order by played_at desc nulls last) filter (where rating is not null))[1] as last_rating,
       max(played_at) as last_played_at
from api.match_players
group by region, season, user_no, nickname;

create view api.rating_history as
select region, season, user_no, nickname, played_at, match_id, class_id, skill_branch, rating, class_rank
from api.match_players
where rating is not null;

-- "pick_rate" is the share of matches in which somebody played the class, so a mirror match counts once.
create view api.class_stats as
with total as (
  select region, season, count(distinct match_id) as matches from api.match_players group by region, season
)
select p.region, p.season, p.class_id, p.skill_branch,
       count(*) as picks,
       round(100.0 * count(distinct p.match_id) / t.matches, 2) as pick_rate,
       count(*) filter (where p.won) as wins,
       count(*) filter (where not p.won) as losses,
       round(100.0 * count(*) filter (where p.won) / nullif(count(p.won), 0), 2) as win_rate,
       round(avg(p.kills), 2) as avg_kills,
       round(avg(p.deaths), 2) as avg_deaths,
       round(avg(p.cc_applied), 2) as avg_cc,
       round(avg(p.damage_done)) as avg_damage_done,
       round(avg(p.damage_taken)) as avg_damage_taken,
       round(avg(p.recovery)) as avg_recovery
from api.match_players p
join total t on t.region = p.region and t.season is not distinct from p.season
group by p.region, p.season, p.class_id, p.skill_branch, t.matches;

create view api.status as
select r.code as region, f.status, count(*) as matches, max(f.discovered_at) as last_discovered_at
from private.match_fetch f
join private.match m on m.id = f.match_id
join private.region r on r.id = m.region_id
group by r.code, f.status;

do $$
begin
  if not exists (select from pg_roles where rolname = 'web_anon') then
    create role web_anon nologin;
  end if;
  if not exists (select from pg_roles where rolname = 'authenticator') then
    create role authenticator login noinherit;
  end if;
end $$;

grant web_anon to authenticator;
grant usage on schema api to web_anon;
grant select on all tables in schema api to web_anon;
