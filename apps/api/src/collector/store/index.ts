// All SQL the collector runs, one module per step.
import pg from 'pg';
import * as alerts from '../../alerts.ts';
import * as guilds from './guilds.ts';
import * as rankList from './rank-list.ts';
import * as ratings from './ratings.ts';
import * as records from './records.ts';
import * as replays from './replays.ts';
import * as tracks from './tracks.ts';

/** The steps' functions, bound to one pool. */
export class Store {
  readonly pool: pg.Pool;

  constructor(connectionString: string | undefined) {
    this.pool = new pg.Pool({ connectionString, max: 10 });
  }

  private bind<A extends unknown[], R>(run: (pool: pg.Pool, ...args: A) => R): (...args: A) => R {
    return (...args) => run(this.pool, ...args);
  }

  rankAgeMs = this.bind(rankList.rankAgeMs);
  saveRankList = this.bind(rankList.saveRankList);

  guildAgeMs = this.bind(guilds.guildAgeMs);
  saveGuilds = this.bind(guilds.saveGuilds);

  claimBatch = this.bind(records.claimBatch);
  releaseBatch = this.bind(records.releaseBatch);
  saveDetails = this.bind(records.saveDetails);

  nextRatingBatch = this.bind(ratings.nextRatingBatch);
  saveRatingChanges = this.bind(ratings.saveRatingChanges);

  nextReplay = this.bind(replays.nextReplay);
  markExpired = this.bind(replays.markExpired);
  markReplayError = this.bind(replays.markReplayError);
  saveReplay = this.bind(replays.saveReplay);
  outdatedReplays = this.bind(replays.outdatedReplays);
  postponeReplay = this.bind(replays.postponeReplay);
  setReplayPath = this.bind(replays.setReplayPath);

  wantsTrack = this.bind(tracks.wantsTrack);
  enqueueTrack = this.bind(tracks.enqueueTrack);
  enqueueParsed = this.bind(tracks.enqueueParsed);
  enqueueSaved = this.bind(tracks.enqueueSaved);
  keptFiles = this.bind(tracks.keptFiles);
  forgetFiles = this.bind(tracks.forgetFiles);
  misplacedFiles = this.bind(tracks.misplacedFiles);
  abandonJobs = this.bind(tracks.abandonJobs);
  claimJob = this.bind(tracks.claimJob);
  saveTrack = this.bind(tracks.saveTrack);
  expireJob = this.bind(tracks.expireJob);
  failJob = this.bind(tracks.failJob);
  moveFile = this.bind(tracks.moveFile);
  purgeTracks = this.bind(tracks.purgeTracks);

  alert = this.bind(alerts.raise);
  clearAlert = this.bind(alerts.clear);
}
