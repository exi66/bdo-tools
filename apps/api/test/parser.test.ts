// Compares the parser with the game's HTTP API on real replays.
// The replays are not part of the repository; the tests are skipped without them.
import assert from 'node:assert/strict';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { test } from 'node:test';
import { parseReplay } from '../src/parser/index.ts';

const root = join(import.meta.dirname, '..', '..', '..', '.local', 'replays');
const cases = existsSync(root)
  ? readdirSync(root).flatMap((region) => readdirSync(join(root, region)).map((id) => join(root, region, id)))
  : [];

test('local replays are available', { skip: cases.length === 0 && 'no .local/replays' }, () => {});

for (const dir of cases) {
  test(`matches the API: ${dir.slice(root.length + 1)}`, () => {
    const api = JSON.parse(readFileSync(join(dir, 'match.json'), 'utf8'));
    const repz = readdirSync(dir).find((f) => f.endsWith('.repz'))!;
    const replay = parseReplay(readFileSync(join(dir, repz)));

    assert.deepEqual(replay.warnings, []);
    assert.equal(replay.players.length, 6);

    for (const expected of [...api._myTeamList, ...api._enemyTeamList]) {
      const player = replay.players.find((p) => p.nickname === expected._userNickname)!;
      assert.ok(player, expected._userNickname);
      assert.ok(player.userNo > 0);
      const sample = JSON.parse(
        readFileSync(join(root, '..', 'examples', `${dir.split(/[\\/]/).at(-2)}-sample.json`), 'utf8'),
      ).rankRow;
      if (sample._userNickname === player.nickname) assert.equal(player.userNo, sample._userNo);
      assert.equal(player.classType, expected._classType);
      assert.equal(player.skillBranch, expected._skillBranchType);
      assert.equal(player.kills, expected._killCount);
      assert.equal(player.deaths, expected._deathCount);
      assert.equal(player.ccApplied, expected._ccAppliedCount);
      assert.equal(player.damageDone, expected._damageDone);
      assert.equal(player.damageTaken, expected._damageTaken);
      assert.equal(player.recovery, expected._recovery);

      assert.equal(replay.kills.filter((k) => k.killer === player.nickname).length, player.kills);
      assert.equal(replay.kills.filter((k) => k.victim === player.nickname).length, player.deaths);
      assert.ok(replay.kills.every((k) => k.killer !== player.nickname || k.killerTeam === player.team));

      assert.ok(player.character?.characterName);
    }

    const myTeam = replay.players.find((p) => p.nickname === api._myTeamList[0]._userNickname)!.team;
    // _myWinRecord: 2 is a won round, 3 a lost one.
    assert.deepEqual(
      replay.rounds.map((r) => (r.winnerTeam === myTeam ? 2 : 3)),
      api._myWinRecord,
    );
  });
}
