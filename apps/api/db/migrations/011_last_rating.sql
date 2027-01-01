-- "last_rating" is the rating a player ended the season with, or has now: the replay holds the one before the
-- match, so the change of that match is added, as the rank list does.
create or replace view api.players as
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
       (array_agg(rating + coalesce(rating_change, 0) order by played_at desc nulls last)
          filter (where rating is not null))[1] as last_rating,
       max(played_at) as last_played_at
from api.match_players
group by region, season, user_no, nickname;
