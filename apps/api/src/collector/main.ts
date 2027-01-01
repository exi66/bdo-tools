// The collector of the Arena. One independent loop per region: rank list when due, then a batch of match details, then one replay.
import { setTimeout as sleep } from 'node:timers/promises';
import { KNOWN_GAME_VERSION } from '../parser/index.ts';
import { loadConfig } from './config.ts';
import { ReplayFiles } from './files.ts';
import { downloadReplay, GameApi } from './game.ts';
import { guard } from './guard.ts';
import { processReplay } from './replay.ts';
import { Store } from './store/index.ts';

const IDLE_MS = 30_000;

const config = loadConfig();
const store = new Store(process.env.DATABASE_URL);
const stop = new AbortController();
const files = new ReplayFiles(config.replayDir, config.holdBytes);

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => stop.abort());

// No time of its own: whatever keeps the container's output (Docker, Dokploy) stamps each line.
const log = (region: string, message: string) => console.log(`${region} ${message}`);

async function collectRankList(api: GameApi, region: string): Promise<void> {
  if ((await store.rankAgeMs(region)) >= config.rankIntervalMs) {
    const list = await api.rankList(region);
    const added = await store.saveRankList(region, list, config.matchLimit);
    log(region, `rank list: ${list.length} rows, ${added} new matches`);
  }
}

async function collectDetails(api: GameApi, region: string): Promise<boolean> {
  const batch = await store.claimBatch(region, config.detailBatch);
  if (!batch) return false;
  try {
    const records = await api.recordDetail(region, batch.userNo, batch.recordNos, config.cookies[region]!);
    await store.saveDetails(region, batch.recordNos, records);
    log(region, `details: ${records.length} of ${batch.recordNos.length}`);
  } catch (error) {
    await store.releaseBatch(region, batch.recordNos);
    throw error;
  }
  return true;
}

async function collectRatings(api: GameApi, region: string): Promise<boolean> {
  const batch = await store.nextRatingBatch(region, config.detailBatch);
  if (!batch) return false;
  const records = await api.recordDetail(region, batch.userNo, batch.recordNos, config.cookies[region]!);
  await store.saveRatingChanges(region, batch.userNo, batch.recordNos, records);
  log(region, `rating changes: ${records.length} of ${batch.recordNos.length}`);
  return true;
}

async function collectReplay(region: string): Promise<boolean> {
  const next = await store.nextReplay(region);
  if (!next) return false;
  const { recordNo, url } = next;

  let file;
  try {
    file = await downloadReplay(url);
  } catch (error) {
    await store.markReplayError(region, recordNo, (error as Error).message);
    log(region, `replay ${recordNo}: ${(error as Error).message}`);
    return true;
  }
  if (!file) {
    await store.markExpired(region, recordNo);
    return true;
  }

  // Saved before parsing, so that a parser bug does not lose a replay the CDN will delete.
  const path = config.keepReplays ? await files.save(region, recordNo, file.data, file.uploadedAt) : null;
  const saved = await processReplay(
    store,
    region,
    recordNo,
    { ...file, path },
    (message) => log(region, message),
    () => files.hold(region, recordNo, file.data, file.uploadedAt),
  );

  // A try that failed may have left the file held.
  if (saved?.replay.gameVersion === KNOWN_GAME_VERSION && !(saved.path && files.isHeld(saved.path))) {
    if (await files.dropHeld(region, recordNo)) await store.clearAlert('hold-full');
  }

  // Movement and skills are left to the replay workers.
  if (
    saved?.replay.gameVersion === KNOWN_GAME_VERSION &&
    (await store.wantsTrack(region, recordNo, config.trackTop, config.trackKeepMonths))
  ) {
    await store.enqueueTrack(
      region,
      recordNo,
      saved.path ?? (await files.save(region, recordNo, file.data, file.uploadedAt)),
    );
  }
  return true;
}

async function run(region: string): Promise<void> {
  // Every region has its own server, so each keeps its own request pacing and pauses.
  const api = new GameApi(config.requestDelayMs);
  const rankList = guard(
    (message) => log(region, message),
    () => collectRankList(api, region),
  );
  const details = guard(
    (message) => log(region, message),
    () => collectDetails(api, region),
  );
  const ratings = guard(
    (message) => log(region, message),
    () => collectRatings(api, region),
  );
  const cookie = config.cookies[region];
  if (!cookie) log(region, 'no cookie from src/collector/cookies.ts, match details are not fetched');
  while (!stop.signal.aborted) {
    await rankList();
    let busy = cookie ? await details() : false;
    if (cookie) busy = (await ratings()) || busy;
    try {
      busy = (await collectReplay(region)) || busy;
    } catch (error) {
      log(region, `replay step failed: ${(error as Error).message}`);
    }
    await sleep(busy ? 1000 : IDLE_MS, undefined, { signal: stop.signal }).catch(() => {});
  }
}

console.log(`collecting ${config.regions.join(', ')}`);
await Promise.all(config.regions.map(run));
await store.pool.end();
