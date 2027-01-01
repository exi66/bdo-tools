// The heavy parsing of replays, apart from the collector so that it does not wait for it. Any number of
// these may run: each job is handed to one of them.
import { readFile } from 'node:fs/promises';
import { setTimeout as sleep } from 'node:timers/promises';
import { loadConfig } from '../collector/config.ts';
import { ReplayFiles } from '../collector/files.ts';
import { downloadReplay } from '../collector/game.ts';
import { Store } from '../collector/store/index.ts';
import type { Job } from '../collector/store/tracks.ts';
import { PARSER_VERSION, parseReplay } from '../parser/index.ts';
import { parseTrack } from '../parser/player.ts';

const IDLE_MS = 30_000;
const PURGE_MS = 60 * 60_000;

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const files = new ReplayFiles(config.replayDir, config.holdBytes);
const stop = new AbortController();
const pause = (ms: number) => sleep(ms, undefined, { signal: stop.signal }).catch(() => {});

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

async function read(job: Job): Promise<Buffer | null> {
  if (job.path) {
    const saved = await readFile(job.path).catch(() => null);
    if (saved) return saved;
  }
  if (!job.url) return null;
  // Only the backlog is downloaded here, one file at a time with the collector's pause.
  await pause(config.requestDelayMs);
  return (await downloadReplay(job.url))?.data ?? null;
}

/** The file of a job that is given up on waits for a parser that understands it. */
async function setAside(job: Pick<Job, 'matchId' | 'region' | 'recordNo' | 'path'>): Promise<void> {
  if (!job.path || config.keepReplays || files.isHeld(job.path)) return;
  const data = await readFile(job.path).catch(() => null);
  const held = data && (await files.hold(job.region, job.recordNo, data));
  await files.remove(job.path);
  await store.moveFile(job.matchId, held);
}

async function work(job: Job): Promise<void> {
  const name = `${job.region} replay ${job.recordNo}`;
  let downloaded = false;
  try {
    const data = await read(job);
    if (!data) return await store.expireJob(job.matchId);
    downloaded = true;
    const started = performance.now();
    const replay = parseReplay(data);
    if (!replay.durationMs) throw new Error('the length of the replay is unknown');
    await store.saveTrack(job.matchId, parseTrack(data, replay.players, replay.durationMs), replay.arena);
    console.log(`${name}: track in ${Math.round(performance.now() - started)} ms`);
    // Held files are left for the reparse, which knows when they are no longer needed.
    if (job.path && !config.keepReplays && !files.isHeld(job.path)) {
      await files.remove(job.path);
      await store.moveFile(job.matchId, null);
    }
  } catch (error) {
    const message = (error as Error).message;
    console.log(`${name}: ${message}`);
    // A CDN that does not answer says nothing about the files.
    if (!(await store.failJob(job.matchId, message)) || !downloaded) return;
    await store.alert(
      `track:${PARSER_VERSION}`,
      `Не разбираются файлы игроков (${job.region}, матч ${job.recordNo}): ${message}.`,
      PARSER_VERSION,
    );
    await setAside(job);
  }
}

console.log('waiting for replays');
let purgedAt = 0;
while (!stop.signal.aborted) {
  try {
    if (Date.now() - purgedAt >= PURGE_MS) {
      const removed = await store.purgeTracks(config.trackKeepMonths);
      if (removed) console.log(`removed ${removed} old tracks`);
      purgedAt = Date.now();
    }
    for (const job of await store.abandonJobs()) {
      const { region, recordNo } = job;
      console.log(`${region} replay ${recordNo}: given up`);
      await store.alert(
        `track:${PARSER_VERSION}`,
        `Не разбираются файлы игроков (${region}, матч ${recordNo}): воркер падает на них.`,
        PARSER_VERSION,
      );
      await setAside(job);
    }
    const job = await store.claimJob();
    if (job) await work(job);
    else await pause(IDLE_MS);
  } catch (error) {
    console.log(`worker: ${(error as Error).message}`);
    await pause(IDLE_MS);
  }
}
await store.pool.end();
