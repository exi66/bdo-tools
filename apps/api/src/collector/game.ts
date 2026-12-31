// The game's in-client web API and the replay CDN.
import { setTimeout as sleep } from 'node:timers/promises';
import { HOSTS } from './config.ts';

const CDN_HOST = 'replay.pearlcdn.com';
const MAX_REPLAY = 64 * 1024 * 1024;

export interface RankRow {
  _userNo: number;
  _userNickname: string;
  _ranking: number;
  _classType: number;
  _skillBranchType: number;
  _winCount: number;
  _drawCount: number;
  _loseCount: number;
  _winAverage: string;
  _recordList: string | null;
}

export interface GuildRow {
  /** Too large for a number, the game sends it as a string. */
  C_guildNo: string;
  C_guildName: string;
  C_masterUserNickname: string;
  C_memberCount: number;
  C_spotSiegeCount: number;
  C_regionKey1: number;
  C_regionKey2: number;
  C_regionKey3: number;
}

const GUILD_PAGE = 255;

export interface Member {
  _userNickname: string;
  _classType: number;
  _skillBranchType: number;
  _killCount: number;
  _deathCount: number;
  _ccAppliedCount: number;
  _damageDone: number;
  _damageTaken: number;
  _recovery: number;
}

export interface MatchRecord {
  _recordNo: number;
  _downloadUrl: string | null;
  _playTime: number;
  _winType: number;
  _myVaryRankRating: number;
  _myWinRecord: number[];
  _myTeamList: Member[];
  _enemyTeamList: Member[];
}

/** The site's bot protection answered instead of the API. It is waited out, never worked around. */
export class BlockedError extends Error {}

/** Turns the game server's answer into JSON, or says why it is not one. */
export function parseAnswer<T>(region: string, method: string, status: number, text: string): T {
  let json: { _resultCode?: number } & Record<string, unknown>;
  try {
    json = JSON.parse(text);
  } catch {
    if (text.includes('_Incapsula_Resource')) throw new BlockedError(`${region} ${method}: blocked by bot protection`);
    // Maintenance pages and bot protection answer with HTML. That is a failure, not an empty result.
    throw new Error(`${region} ${method}: HTTP ${status}, not JSON`);
  }
  if (status < 200 || status >= 300 || json._resultCode !== 0) {
    throw new Error(`${region} ${method}: HTTP ${status}, result ${json._resultCode}`);
  }
  return json as T;
}

export class GameApi {
  private nextAt = 0;
  private readonly delayMs: number;

  constructor(delayMs: number) {
    this.delayMs = delayMs;
  }

  private async post<T>(
    region: string,
    method: string,
    body: Record<string, string>,
    cookie?: string,
    section = 'Solare/Replay',
  ): Promise<T> {
    await sleep(Math.max(0, this.nextAt - Date.now()));
    this.nextAt = Date.now() + this.delayMs;
    const response = await fetch(`https://${HOSTS[region]}/${section}/${method}`, {
      method: 'POST',
      headers: { 'User-Agent': 'BlackDesert', ...(cookie && { Cookie: cookie }) },
      body: new URLSearchParams(body),
      signal: AbortSignal.timeout(60_000),
    });
    return parseAnswer<T>(region, method, response.status, await response.text());
  }

  async rankList(region: string): Promise<RankRow[]> {
    const json = await this.post<{ _rankList: RankRow[] }>(region, 'GetRankList', {
      _serviceType: region,
      _classType: '-1',
      _pageNo: '1',
    });
    if (!Array.isArray(json._rankList) || !json._rankList.length) throw new Error(`${region}: empty rank list`);
    return json._rankList;
  }
  /** Every page of the guild ranking. */
  async guildRankList(region: string): Promise<GuildRow[]> {
    const guilds: GuildRow[] = [];
    for (let page = 1; ; page++) {
      const json = await this.post<{ _guildRankList: GuildRow[]; _totalCount: number }>(
        region,
        'GetGuildRankList',
        { rankingType: '1', page: String(page), pageLength: String(GUILD_PAGE) },
        undefined,
        'GuildRank/Index',
      );
      // An empty answer must not wipe what is known.
      if (!Array.isArray(json._guildRankList) || !json._guildRankList.length)
        throw new Error(`${region}: empty guild ranking`);
      guilds.push(...json._guildRankList);
      if (page * GUILD_PAGE >= json._totalCount) return guilds;
    }
  }

  async recordDetail(region: string, userNo: string, recordNos: string[], cookie: string): Promise<MatchRecord[]> {
    const json = await this.post<{ _recordList: MatchRecord[] }>(
      region,
      'GetRecordDetail',
      {
        _userNo: userNo,
        _recordNoList: recordNos.join(','),
      },
      cookie,
    );
    if (!Array.isArray(json._recordList)) throw new Error(`${region}: no record list in the answer`);
    return json._recordList;
  }
}

/** Returns null when the CDN no longer has the file. */
export async function downloadReplay(url: string): Promise<{ data: Buffer; uploadedAt: Date | null } | null> {
  const target = new URL(url);
  if (target.protocol !== 'https:' || target.hostname !== CDN_HOST) throw new Error(`unexpected replay host: ${url}`);
  const response = await fetch(target, { redirect: 'error', signal: AbortSignal.timeout(120_000) });
  if (response.status === 404 || response.status === 403) return null;
  if (!response.ok) throw new Error(`CDN: HTTP ${response.status}`);
  if (Number(response.headers.get('content-length')) > MAX_REPLAY) throw new Error('CDN: replay is too large');
  const data = Buffer.from(await response.arrayBuffer());
  const modified = response.headers.get('last-modified');
  return { data, uploadedAt: modified ? new Date(modified) : null };
}
