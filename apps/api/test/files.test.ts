import assert from 'node:assert/strict';
import { mkdir, mkdtemp, readFile, rm, stat, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { setTimeout as sleep } from 'node:timers/promises';
import { ReplayFiles } from '../src/collector/files.ts';

test('old replays and those beyond the room are removed, the kept and held ones stay', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'replays-'));
  try {
    const files = new ReplayFiles(dir, 1000);
    const data = Buffer.alloc(10);
    // The times of the matches, long past, say nothing of how long a file has been here.
    const save = async (recordNo: string) => {
      const path = await files.save('EU', recordNo, data, new Date(0));
      await sleep(20);
      return path;
    };
    const kept = await save('1');
    const old = await save('2');
    const recent = await save('3');
    const held = (await files.hold('EU', '4', data))!;

    assert.deepEqual(await files.purge(60_000, 1000, new Set([kept])), []);
    assert.deepEqual(await files.purge(60_000, 10, new Set([kept])), [old], 'room for one');
    assert.deepEqual(await files.purge(60_000, 10, new Set([kept]), Date.now() + 120_000), [recent]);
    for (const path of [kept, held]) await stat(path);

    const part = join(dir, 'favorites', 'EU', '5.repz.part');
    await mkdir(join(dir, 'favorites', 'EU'), { recursive: true });
    await writeFile(part, data);
    await files.purge(60_000, 1000, new Set([kept]));
    await stat(part);
    await files.purge(60_000, 1000, new Set([kept]), Date.now() + 2 * 3_600_000);
    await assert.rejects(stat(part), 'an abandoned copy goes');
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a favourite goes to its folder and back, and is not removed there', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'replays-'));
  try {
    const files = new ReplayFiles(dir, 1000);
    const path = await files.save('EU', '1', Buffer.from('replay'), new Date(0));
    const kept = (await files.copyAcross(path))!;
    assert.equal(kept, join(dir, 'favorites', 'EU', '1.repz'));
    assert.equal((await stat(kept)).mtimeMs, 0, 'the time of the match goes with it');
    await files.remove(path);
    assert.deepEqual(await files.purge(0, 0, new Set(), Date.now() + 120_000), []);
    assert.equal(await files.copyAcross(kept), path);
    assert.equal(await readFile(path, 'utf8'), 'replay');
    assert.equal(await files.copyAcross(join(dir, 'EU', '2.repz')), null);
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});
