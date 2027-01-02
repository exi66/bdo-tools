-- The 3D view needs the height of the players. Tracks read without it are queued to be read again; until then their
-- matches have none.
update private.replay_job set status = 'pending', attempts = 0, retry_at = now(), error = null, updated_at = now()
where match_id in (select match_id from private.match_track where not (data->'players'->0) ? 'y');

delete from private.match_track where not (data->'players'->0) ? 'y';
