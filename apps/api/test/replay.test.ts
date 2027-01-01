import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processReplay } from '../src/collector/replay.ts';
import { KNOWN_GAME_VERSION } from '../src/parser/index.ts';
import type { Replay } from '../src/parser/index.ts';
import { replay as sample } from './fixtures.ts';

// The made-up match has a short log; without one the totals are not compared.
const replay: Replay = { ...sample, gameVersion: KNOWN_GAME_VERSION, kills: [] };
const file = { data: Buffer.alloc(0), path: null, uploadedAt: null };
const run = async (parse: () => Replay, save: () => Promise<void> = async () => {}, held: string | null = 'held') => {
  const calls: string[] = [];
  await processReplay(
    {
      saveReplay: save,
      markReplayError: async () => void calls.push('error recorded'),
      postponeReplay: async () => void calls.push('postponed'),
      alert: async (_key: string) => void calls.push(`alert ${_key.split(':')[0]}`),
    },
    'EU',
    '1',
    file,
    () => {},
    async () => held,
    parse,
  );
  return calls;
};
const bad = () => {
  throw new Error('bad file');
};

test('a failed parse is kept and told about, a failed save is only recorded', async () => {
  assert.deepEqual(await run(bad), ['alert broken', 'error recorded']);
  assert.deepEqual(await run(bad, undefined, null), ['alert broken', 'alert hold-full', 'postponed']);
  assert.deepEqual(
    await run(
      () => replay,
      async () => {
        throw new Error('connection lost');
      },
    ),
    ['error recorded'],
  );
  assert.deepEqual(await run(() => replay), []);
});

test('a new game version is told about, and saved only when it looks like a match', async () => {
  const next = { ...replay, gameVersion: 999 };
  assert.deepEqual(await run(() => next), ['alert version']);
  assert.deepEqual(await run(() => ({ ...next, players: next.players.slice(1) })), ['alert version', 'error recorded']);
});
