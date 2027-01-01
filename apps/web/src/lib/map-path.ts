// The address of the siege map. A cloud map that is shared is a part of it: /sieges/map/<id>.
export const MAP_PATH = '/sieges/map';

const IN_PATH = /\/sieges\/map(?:\/([^/]+))?\/?$/;

export const isMapPage = (path: string) => IN_PATH.test(path);

export const mapIdIn = (path: string) => IN_PATH.exec(path)?.[1] ?? null;

/** The same address of the map with another map in it, or with none. */
export const withMapId = (path: string, id: string | null) =>
  path.replace(IN_PATH, id ? `${MAP_PATH}/${id}` : MAP_PATH);
