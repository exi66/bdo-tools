-- Who holds what after the sieges, as the game's guild ranking tells it. Only the guilds that hold something are
-- kept, and only as they are now: every reading replaces the region's rows.
create table private.guild_holding (
  region_id   smallint not null references private.region,
  guild_no    bigint not null,
  name        text not null,
  master      text not null,
  members     int not null,
  -- Nodes held: a guild needs one to take part in the war for a territory.
  nodes       int not null,
  -- The game's region keys of the castles held.
  territories int[] not null,
  primary key (region_id, guild_no)
);

alter table private.region add column guilds_at timestamptz; -- when the guild ranking was last read

create view api.guild_holdings as
select r.code as region, g.name, g.master, g.members, g.nodes, g.territories, r.guilds_at as fetched_at
from private.guild_holding g
join private.region r on r.id = g.region_id;

grant select on api.guild_holdings to web_anon;
