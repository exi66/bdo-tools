import { afterEach, expect, test, vi } from 'vitest';
import { download } from '@/components/match/replay/download';

afterEach(() => vi.unstubAllGlobals());

test('the share is counted by the size in the header, whatever the server says', async () => {
  const file = new Uint8Array(100);
  new DataView(file.buffer).setUint32(8, file.length, true);
  // The header comes in two pieces, and the length the server gives is that of the compressed file.
  const body = new ReadableStream({
    start(controller) {
      for (const [from, to] of [
        [0, 5],
        [5, 50],
        [50, 100],
      ]) {
        controller.enqueue(file.slice(from, to));
      }
      controller.close();
    },
  });
  vi.stubGlobal('fetch', async () => new Response(body, { headers: { 'content-length': '40' } }));

  const shares: number[] = [];
  const got = await download('arena.glb', (share) => shares.push(share));

  expect(shares).toEqual([0.5, 1]);
  expect(new Uint8Array(got)).toEqual(file);
});
