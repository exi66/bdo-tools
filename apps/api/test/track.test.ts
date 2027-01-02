import assert from 'node:assert/strict';
import { mkdtemp, rm, stat } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { ReplayFiles } from '../src/collector/files.ts';
import { parsePlayer } from '../src/parser/player.ts';
import { nameFiles } from '../src/parser/index.ts';
import { parseRoster } from '../src/parser/match.ts';

// A player file with three points of the way and one or two records in every section read.
function playerFile(): Buffer {
  const u64 = (v: number) => {
    const b = Buffer.alloc(8);
    b.writeBigUInt64LE(BigInt(v));
    return b;
  };
  const record = (size: number, at: number, write: (b: Buffer) => void) => {
    const b = Buffer.alloc(size);
    u64(at).copy(b);
    write(b);
    return b;
  };
  const section = (tag: number, records: Buffer[]) => {
    const head = Buffer.alloc(5);
    head.writeUInt8(tag);
    head.writeUInt32LE(records.length, 1);
    return Buffer.concat([head, ...records]);
  };
  const header = Buffer.from('PABR\0\0\0\0\0');
  header.writeUInt32LE(3, 5);
  const points = [0, 250, 500].map((at, i) =>
    record(24, at, (b) => {
      b.writeFloatLE(100 + i * 10, 8);
      b.writeFloatLE(40 + i, 12);
      b.writeFloatLE(-200, 16);
    }),
  );
  const health = [
    [0, 900],
    [400, 300],
  ].map(([at, hp]) => record(16, at!, (b) => b.writeFloatLE(hp!, 8)));
  return Buffer.concat([
    header,
    ...points,
    section(4, health),
    section(5, [record(16, 100, (b) => b.writeUInt32LE(50, 8))]),
    section(6, [
      record(32, 0, (b) => {
        b.writeUInt32LE(700, 12);
        b.writeUInt32LE(1000, 20);
      }),
    ]),
    section(11, [
      record(16, 300, (b) => {
        b.writeUInt16LE(1, 8);
        b.writeUInt16LE(92, 10);
      }),
    ]),
  ]);
}

test('a player file gives an even series of differences and the skills', () => {
  const track = parsePlayer(playerFile(), 7, 750);
  assert.deepEqual(track.x, [100, 10, 10, 0]);
  assert.deepEqual(track.y, [40, 1, 1, 0]);
  assert.deepEqual(track.z, [-200, 0, 0, 0]);
  // 900 until the change at 400 ms; before the first record of a series stands the first value.
  assert.deepEqual(track.hp, [900, 0, -600, 0]);
  assert.deepEqual(track.mp, [50, 0, 0, 0]);
  assert.deepEqual([track.maxHp, track.maxMp, track.maxSp], [900, 50, 1000]);
  assert.deepEqual(track.skills, [[300, 92, 1]]);
});

test('held files take only their room, and what is held stays', async () => {
  const dir = await mkdtemp(join(tmpdir(), 'bdo-files-'));
  try {
    const files = new ReplayFiles(dir, 10);
    const first = (await files.hold('EU', '1', Buffer.alloc(8)))!;
    assert.ok(files.isHeld(first));
    assert.equal(await files.hold('EU', '2', Buffer.alloc(8)), null);
    assert.equal(await files.hold('EU', '1', Buffer.alloc(8)), first);
    assert.equal(files.isHeld(await files.release('EU', '1', first)), false);
    assert.notEqual(await files.hold('EU', '2', Buffer.alloc(8)), null);
    assert.equal(await files.dropHeld('EU', '2'), true);
    assert.equal(await files.dropHeld('EU', '2'), false);
    // The file is dated like the match, which is all a reparse has to go by.
    const uploaded = new Date('2026-05-01T10:00:00Z');
    const dated = await files.save('EU', '3', Buffer.alloc(1), uploaded);
    assert.equal((await stat(dated)).mtime.getTime(), uploaded.getTime());
  } finally {
    await rm(dir, { recursive: true, force: true });
  }
});

test('a player who came back is given the file that nobody else claims', () => {
  const roster = [
    { id: 1, nickname: 'stayed' },
    { id: 2, nickname: 'returned' },
  ];
  const warnings: string[] = [];
  nameFiles(roster, ['1.rep', '3.rep', '4_Monster.rep', 'version.rep'], warnings);
  assert.deepEqual(
    roster.map((p) => p.id),
    [1, 3],
  );
  assert.deepEqual(warnings, []);
  // With two lost there is no telling whose is whose.
  nameFiles(roster, ['5.rep', '6.rep'], warnings);
  assert.deepEqual(warnings, ['no player file of stayed, returned']);
});

test('the roster ends with its sixth player, whatever follows', () => {
  const buf = Buffer.alloc(6 + 7 * 192 + 16);
  const block = (at: number, n: number) => {
    buf.write(`player${n}`, at, 'utf16le');
    buf.writeBigUInt64LE(BigInt(n), at + 62);
    buf.writeBigUInt64LE(BigInt(100 + n), at + 78);
    buf.writeUInt8(n > 3 ? 1 : 0, at + 180);
  };
  for (let n = 1; n <= 7; n++) block(6 + (n - 1) * 192 + (n > 3 ? 16 : 0), n);
  // The last one has no file, as one who left may have none.
  const roster = parseRoster(buf, (id) => id < 106);
  assert.deepEqual(
    roster.map((p) => p.userNo),
    [1, 2, 3, 4, 5, 6],
  );
});
