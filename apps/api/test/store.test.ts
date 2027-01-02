// The collector's steps against a real database, then the views as the site reads them.
// Needs TEST_DATABASE_URL pointing at an empty, migrated database; `pnpm test` provides one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as schemas from '../../web/src/lib/api/schemas.ts';
import { Store } from '../src/collector/store/index.ts';
import { ReplayJob } from '../../web/src/lib/api/schemas.ts';
import { replayRoutes } from '../src/auth/replays.ts';
import { RECORD_NO, rankRow, record, replay } from './fixtures.ts';

const url = process.env.TEST_DATABASE_URL;
const REGION = 'TEST';

/** What the site expects of each view it reads. */
const VIEWS = {
  leaderboard: schemas.LeaderboardRow,
  matches: schemas.Match,
  match_players: schemas.MatchPlayer.extend(schemas.MatchMember.shape),
  rounds: schemas.Round,
  kills: schemas.Kill,
  players: schemas.PlayerTotals,
  class_stats: schemas.ClassStats,
  seasons: schemas.Season,
  guild_holdings: schemas.GuildHolding,
  match_tracks: schemas.MatchTrack,
};

test('matches go from the rank list to the API views', { skip: !url && 'no database' }, async () => {
  const store = new Store(url);
  const rows = async (sql: string, values: unknown[] = []) => (await store.pool.query(sql, values)).rows;
  try {
    await rows(`insert into private.region (code) values ($1) on conflict do nothing`, [REGION]);
    await rows(
      `insert into private.season (region_id, name, type, period)
       select id, 'running', 'solo', tstzrange(now() - interval '30 days', now() + interval '30 days')
       from private.region where code = $1`,
      [REGION],
    );

    // One account on two classes: one row, the class with more matches first.
    const list = [rankRow(100, 'Ann', 1, RECORD_NO), rankRow(100, 'Ann', 2, '1,2')];
    assert.equal(await store.saveRankList(REGION, list, 1), 1, 'only the newest is queued');
    assert.equal(await store.saveRankList(REGION, list, 1), 0, 'the same list adds nothing');
    const [leader, ...others] = await rows('select * from api.leaderboard where region = $1', [REGION]);
    assert.equal(others.length, 0);
    assert.deepEqual(
      leader.classes.map((c: { class_id: number }) => c.class_id),
      [2, 1],
    );

    const batch = (await store.claimBatch(REGION, 10))!;
    assert.deepEqual(batch.recordNos, [RECORD_NO]);
    assert.equal(await store.claimBatch(REGION, 10), null, 'a claimed batch is not handed out twice');
    await store.releaseBatch(REGION, batch.recordNos);
    assert.deepEqual((await store.claimBatch(REGION, 10))!.recordNos, [RECORD_NO]);
    await store.saveDetails(REGION, batch.recordNos, [record]);

    // A replay that fails is taken again three times, each after a pause.
    const dueNow = () => rows(`update private.match_fetch set retry_at = now() where status = 'detailed'`);
    for (let attempt = 1; attempt <= 4; attempt++) {
      assert.equal((await store.nextReplay(REGION))?.recordNo, RECORD_NO, `attempt ${attempt}`);
      assert.equal(await store.nextReplay(REGION), null, 'not before the pause is over');
      await store.markReplayError(REGION, RECORD_NO, 'broken');
      await dueNow();
    }
    assert.equal(await store.nextReplay(REGION), null);
    assert.equal((await rows('select status from private.match_fetch'))[0].status, 'failed');

    const uploadedAt = new Date(Date.now() - 86_400_000);
    await store.saveReplay(REGION, RECORD_NO, replay, { path: null, uploadedAt });
    // Parsing again replaces rows and keeps what only the API knows.
    await store.saveReplay(REGION, RECORD_NO, replay, { path: null, uploadedAt: null });
    const [match] = await rows('select * from api.matches where region = $1', [REGION]);
    assert.equal(match.status, 'parsed');
    assert.equal(match.played_at.toISOString(), uploadedAt.toISOString());
    assert.equal(match.season, 'running');
    assert.deepEqual([match.score_team0, match.score_team1, match.winner_team], [3, 1, 0]);
    const members = await rows(
      'select nickname, won, rating_change from api.match_players where region = $1 order by nickname',
      [REGION],
    );
    assert.equal(members.length, 6);
    assert.deepEqual(members[0], { nickname: 'Ann', won: true, rating_change: 12 });
    assert.equal((await rows('select rating from api.leaderboard where region = $1', [REGION]))[0].rating, 1512);

    // The match of a top player waits for a worker, whose track is kept for some months.
    assert.equal(await store.wantsTrack(REGION, RECORD_NO, 0, 6), false);
    assert.equal(await store.wantsTrack(REGION, RECORD_NO, 100, 6), true);
    await store.enqueueTrack(REGION, RECORD_NO, '/data/5001.repz');
    const job = (await store.claimJob())!;
    assert.deepEqual([job.recordNo, job.path], [RECORD_NO, '/data/5001.repz']);
    assert.equal(await store.claimJob(), null, 'a claimed job is not handed out twice');
    // A job whose worker dies every time says nothing: after its attempts it is given up.
    assert.deepEqual(await store.abandonJobs(), [], 'it may still be running');
    await rows('update private.replay_job set attempts = 4, retry_at = now()');
    assert.deepEqual(await store.abandonJobs(), [
      { matchId: job.matchId, region: REGION, recordNo: RECORD_NO, path: '/data/5001.repz' },
    ]);
    assert.equal(await store.claimJob(), null);
    // Queued again, as by a reparse, it starts anew.
    await store.enqueueTrack(REGION, RECORD_NO, '/data/5001.repz');
    assert.equal((await store.claimJob())!.attempts, 1);
    // By hand: the match waits again, ahead of the others.
    await rows('update private.match set game_version = 217'); // one the parser knows
    await rows(`update private.replay_job set status = 'failed'`);
    const byHand = replayRoutes(store.pool);
    const ask = async (method = 'GET') =>
      ReplayJob.parse(await (await byHand.request(`/${job.matchId}`, { method })).json()).state;
    assert.equal(await ask(), 'failed');
    assert.equal(await ask('POST'), 'queued');
    const again = await byHand.request(`/${job.matchId}`, { method: 'POST' });
    assert.deepEqual(await again.json(), { state: 'queued', already: true });
    assert.equal((await store.claimJob())!.attempts, 1);
    const series = [1, 0];
    const player = {
      x: series,
      y: series,
      z: series,
      hp: series,
      mp: series,
      sp: series,
      maxHp: 1,
      maxMp: 1,
      maxSp: 1,
    };
    await store.saveTrack(job.matchId, {
      step: 250,
      players: [{ userNo: 100, ...player, skills: [[1200, 92, 1], [1300, 5, 1]] }], // prettier-ignore
    }, { x: 10, z: 20 }); // prettier-ignore
    assert.deepEqual(await rows('select arena_x, arena_z from private.match'), [{ arena_x: 10, arena_z: 20 }]);
    // An alert is raised once, and again by a newer parser.
    await store.alert('version:1', 'a', 4);
    await rows('update private.alert set sent_at = now()');
    await store.alert('version:1', 'b', 4);
    assert.equal((await rows('select sent_at is null as unsent from private.alert'))[0].unsent, false);
    await store.alert('version:1', 'c', 5);
    assert.deepEqual(await rows('select message, parser_version, sent_at from private.alert'), [
      { message: 'c', parser_version: 5, sent_at: null },
    ]);
    await store.clearAlert('version:1');
    assert.deepEqual(await rows('select skill_id, at_ms from private.skill_use'), [{ skill_id: 92, at_ms: 1200 }]);
    assert.equal((await rows('select has_track from api.matches where region = $1', [REGION]))[0].has_track, true);
    assert.equal(await store.wantsTrack(REGION, RECORD_NO, 100, 6), false, 'it has one');
    assert.equal(await ask(), 'done');

    // A teammate on the rank list is asked for their own change, once.
    await store.saveRankList(REGION, [...list, rankRow(101, 'Bob', 2, null)]);
    const unasked = (await store.nextRatingBatch(REGION, 10))!;
    assert.deepEqual(unasked, { userNo: '101', recordNos: [RECORD_NO] });
    await store.saveRatingChanges(REGION, unasked.userNo, unasked.recordNos, [{ ...record, _myVaryRankRating: 7 }]);
    assert.equal(await store.nextRatingBatch(REGION, 10), null);
    assert.equal(
      (await rows('select rating_change from api.match_players where nickname = $1', ['Bob']))[0].rating_change,
      7,
    );

    // A new place closes the old row and opens another; a class off the list is closed; a rename keeps the player.
    await store.saveRankList(REGION, [{ ...rankRow(100, 'Renamed', 1, null), _ranking: 2 }]);
    const history = await rows(
      'select nickname, place, valid_to is null as open from api.standings where user_no = 100 order by valid_from',
    );
    assert.deepEqual(
      history.map((r) => [r.nickname, r.place, r.open]),
      [
        ['Renamed', 1, false],
        ['Renamed', 2, true],
      ],
    );
    const classes = await rows(
      'select class_id, valid_to is null as open from api.player_classes where user_no = 100 order by class_id',
    );
    assert.deepEqual(classes, [
      { class_id: 1, open: true },
      { class_id: 2, open: false },
    ]);

    // A season that is over shows the list as it ended.
    await rows(
      `insert into private.season (region_id, name, type, period)
       select id, 'over', 'solo', tstzrange(now() - interval '90 days', now() - interval '60 days')
       from private.region where code = $1`,
      [REGION],
    );
    // As if the first list had been read during that season.
    for (const table of ['private.rank', 'private.player_class']) {
      await rows(
        `update ${table} set valid_from = now() - interval '80 days', valid_to = now() - interval '50 days'
         where valid_to is not null and player_id in (select id from private.player where user_no = 100)`,
      );
    }
    const [finished] = await rows(
      `select place, current, cardinality(class_ids) as classes from api.leaderboard where region = $1 and season = 'over'`,
      [REGION],
    );
    assert.deepEqual(finished, { place: 1, current: false, classes: 1 });

    const guild = {
      C_guildNo: '10000000000019641',
      C_guildName: 'Holders',
      C_masterUserNickname: 'Ann',
      C_memberCount: 40,
      C_spotSiegeCount: 1,
      C_regionKey1: 229,
      C_regionKey2: 0,
      C_regionKey3: 0,
    };
    const idle = {
      ...guild,
      C_guildNo: '10000000000019642',
      C_guildName: 'Idle',
      C_spotSiegeCount: 0,
      C_regionKey1: 0,
    };
    assert.equal(await store.saveGuilds(REGION, [guild, guild, idle]), 1);
    assert.deepEqual(
      await rows('select name, nodes, territories from api.guild_holdings where region = $1', [REGION]),
      [{ name: 'Holders', nodes: 1, territories: [229] }],
    );

    // Every view answers in the shape the site reads. As JSON, which is what PostgREST sends.
    for (const [view, schema] of Object.entries(VIEWS)) {
      const [{ list: answer }] = await rows(`select json_agg(t) as list from api.${view} t`);
      assert.ok(answer?.length, `${view} is empty`);
      for (const row of answer) schema.parse(row);
    }
    await rows(`update private.match set played_at = now() - interval '7 months'`);
    assert.equal(await store.purgeTracks(6), 1);
    assert.equal((await rows('select count(*)::int as n from private.skill_use'))[0].n, 0);
  } finally {
    await store.pool.end();
  }
});
