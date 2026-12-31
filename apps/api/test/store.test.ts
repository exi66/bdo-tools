// The collector's steps against a real database, then the views as the site reads them.
// Needs TEST_DATABASE_URL pointing at an empty, migrated database; `pnpm test` provides one.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import * as schemas from '../../web/src/lib/api/schemas.ts';
import { Store } from '../src/collector/store/index.ts';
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
  } finally {
    await store.pool.end();
  }
});
