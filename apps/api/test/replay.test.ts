import assert from 'node:assert/strict';
import { test } from 'node:test';
import { processReplay } from '../src/collector/replay.ts';
import type { Replay } from '../src/parser/index.ts';

const file = { data: Buffer.alloc(0), path: null, uploadedAt: null };
const run = async (parse: () => Replay, save: () => Promise<void>) => {
  const calls: string[] = [];
  await processReplay(
    {
      saveReplay: save,
      markReplayError: async () => void calls.push('error recorded'),
    },
    'EU',
    '1',
    file,
    () => {},
    parse,
  );
  return calls;
};
const parsed = () => ({ score: [3, 0] }) as unknown as Replay;

test('a failed parse and a failed save are both recorded', async () => {
  assert.deepEqual(
    await run(
      () => {
        throw new Error('bad file');
      },
      async () => {},
    ),
    ['error recorded'],
  );
  assert.deepEqual(
    await run(parsed, async () => {
      throw new Error('connection lost');
    }),
    ['error recorded'],
  );
  assert.deepEqual(await run(parsed, async () => {}), []);
});
