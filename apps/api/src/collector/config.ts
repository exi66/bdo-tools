import { sessionCookie } from './cookies.ts';

export const HOSTS: Record<string, string> = {
  RU: 'game.ru.playblackdesert.com',
  EU: 'eu-game.naeu.playblackdesert.com',
  NA: 'na-game.naeu.playblackdesert.com',
  KR: 'game.kr.playblackdesert.com',
  JP: 'jp-game.blackdesert.pearlabyss.com',
  TW: 'tw-game.blackdesert.pearlabyss.com',
  SA: 'game.sa.playblackdesert.com',
  ASIA: 'asia-game.blackdesert.pearlabyss.com',
  TR: 'tr-game.blackdesert.pearlabyss.com',
};

function number(name: string, fallback: number, minimum: number): number {
  const value = Number(process.env[name] || fallback);
  if (!Number.isFinite(value) || value < minimum) throw new Error(`${name} must be a number >= ${minimum}`);
  return value;
}

export function loadConfig() {
  const regions = (process.env.REGIONS || 'RU,EU')
    .split(',')
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean);
  for (const region of regions) if (!HOSTS[region]) throw new Error(`unknown region ${region}`);
  return {
    regions,
    cookies: Object.fromEntries(regions.map((r) => [r, sessionCookie(r)])),
    rankIntervalMs: number('RANK_INTERVAL_MINUTES', 1, 1) * 60_000,
    // Sieges end once a day at most, the ranking need not be read often.
    guildIntervalMs: number('GUILD_INTERVAL_MINUTES', 60, 5) * 60_000,
    // Many instances may run against one game server, hence the floor.
    requestDelayMs: number('REQUEST_DELAY_MS', 5000, 1000),
    detailBatch: Math.floor(number('DETAIL_BATCH', 20, 1)),
    // 0 takes every match of the rank list.
    matchLimit: Math.floor(number('MATCH_LIMIT', 0, 0)),
    // How long and how much of the replay files is kept; the favourites of users are kept besides.
    replayKeepMs: number('REPLAY_KEEP_DAYS', 1, 0) * 86_400_000,
    replayKeepBytes: number('REPLAY_KEEP_GB', 5, 0) * 1024 ** 3,
    replayDir: process.env.REPLAY_DIR || './data/replays',
    // Movement and skills are parsed for matches with someone of this top of the rank list; 0 turns it off.
    trackTop: Math.floor(number('TRACK_TOP', 100, 0)),
    trackKeepMonths: Math.floor(number('TRACK_KEEP_MONTHS', 6, 1)),
    // Room for the replays the parser cannot be trusted with.
    holdBytes: number('REPLAY_HOLD_GB', 5, 0) * 1024 ** 3,
  };
}

export type Config = ReturnType<typeof loadConfig>;
