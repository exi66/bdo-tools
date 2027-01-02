-- The 3D view needs the height of the players. Tracks read without it are dropped, not read again: their matches have
-- none, as those parsed before tracks were made.
delete from private.skill_use
where match_id in (select match_id from private.match_track where not (data->'players'->0) ? 'y');

delete from private.match_track where not (data->'players'->0) ? 'y';
