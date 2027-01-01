// A made-up match, shaped like the game's answer and a parsed replay.
import type { MatchRecord, Member, RankRow } from '../src/collector/game.ts';
import type { Player, Replay } from '../src/parser/index.ts';

export const RECORD_NO = '5001';

const NAMES = ['Ann', 'Bob', 'Cid', 'Dee', 'Eve', 'Fox'];

const players = NAMES.map((nickname, i) => ({
  userNo: 100 + i,
  nickname,
  team: i < 3 ? 0 : 1,
  classType: i + 1,
  skillBranch: 1,
  kills: i,
  deaths: 5 - i,
  ccApplied: 2,
  damageDone: 1000 * i,
  damageTaken: 500,
  recovery: 100,
  rating: 1500 + i,
  classRank: i + 1,
  character: { characterName: `${nickname}Char`, guildName: 'Guild' },
})) as unknown as Player[];

export const replay: Replay = {
  parserVersion: 1,
  gameVersion: 1,
  durationMs: 300_000,
  arena: { x: -170963, z: -521750 },
  score: [3, 1],
  winnerTeam: 0,
  rounds: [0, 0, 1, 0].map((winnerTeam, i) => ({
    round: i + 1,
    startMs: i * 60_000,
    endMs: i * 60_000 + 50_000,
    winnerTeam: winnerTeam as 0 | 1,
  })),
  kills: [{ atMs: 1000, round: 1, killer: 'Ann', victim: 'Dee', killerTeam: 0, code: 1 }],
  players,
  warnings: [],
};

const member = (p: Player): Member => ({
  _userNickname: p.nickname,
  _classType: p.classType,
  _skillBranchType: p.skillBranch,
  _killCount: p.kills,
  _deathCount: p.deaths,
  _ccAppliedCount: p.ccApplied,
  _damageDone: p.damageDone,
  _damageTaken: p.damageTaken,
  _recovery: p.recovery,
});

/** The answer for the first player, who gained `_myVaryRankRating` in it. */
export const record: MatchRecord = {
  _recordNo: Number(RECORD_NO),
  _downloadUrl: 'https://replay.pearlcdn.com/test.repz',
  _playTime: 300,
  _winType: 0,
  _myVaryRankRating: 12,
  _myWinRecord: [1, 1, 0, 1],
  _myTeamList: players.slice(0, 3).map(member),
  _enemyTeamList: players.slice(3).map(member),
};

export function rankRow(userNo: number, nickname: string, classType: number, records: string | null): RankRow {
  return {
    _userNo: userNo,
    _userNickname: nickname,
    _ranking: 1,
    _classType: classType,
    _skillBranchType: 1,
    _winCount: 7,
    _drawCount: 0,
    _loseCount: 3,
    _winAverage: '70',
    _recordList: records,
  };
}
