// The game region is a part of the address of the pages whose data depends on it: /solare/eu/classes,
// /sieges/ru. The cookie keeps the one chosen last: an address without a region is redirected to it.
export const REGION_KEY = 'region';

/** The regions this site collects, from the server's environment. */
export const configuredRegions = () =>
  (process.env.REGIONS || 'RU,EU')
    .split(',')
    .map((r) => r.trim().toUpperCase())
    .filter(Boolean);

/** A tool and the region after it; "map" and "match" are longer than any code of a region. */
const IN_PATH = /^\/(solare|sieges)\/([a-z]{2}|asia)(?=\/|$)/;

export const regionInPath = (path: string) => IN_PATH.exec(path)?.[2]?.toUpperCase();

/** The address as the menu knows it. */
export const stripRegion = (path: string) => path.replace(IN_PATH, '/$1');

/** The same page in another region. */
export const inRegion = (path: string, region: string) => path.replace(IN_PATH, `/$1/${region.toLowerCase()}`);

export const ladderPath = (region: string) => `/solare/${region.toLowerCase()}`;

export const playerPath = (region: string, userNo: number | string) => `${ladderPath(region)}/player/${userNo}`;
