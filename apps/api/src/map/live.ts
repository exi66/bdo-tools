// The live connection of a map. The server sends {event, data}: "object", "map", "presence", "ping" and, to the
// owner, "watchers". The owner sends the cursor and what they are doing, the others send nothing.
import { upgradeWebSocket } from '@hono/node-server';
import { Hono, type Context } from 'hono';
import type pg from 'pg';
import type { Hub, Peer } from './hub.ts';
import { mapAccess, missing, type MapEnv } from './model.ts';
import { presenceOf } from './presence.ts';

/** Keeps a quiet connection from being closed by a proxy. */
const PING_MS = 25_000;
/** A viewer this close code is sent to must not come back. */
export const CLOSED = 4004;

export function liveRoutes(pool: pg.Pool, hub: Hub, frontUrl: string) {
  const routes = new Hono<MapEnv>();
  const { find, readable } = mapAccess(pool);

  routes.get(
    '/:mapId/live',
    async (c, next) => {
      // A browser lets any page open a socket with the user's cookie, so the page is checked here.
      if (c.req.header('origin') !== frontUrl) return c.json({ error: 'wrong origin' }, 403);
      return (await readable(c)) ? next() : missing(c);
    },
    upgradeWebSocket(async (c) => {
      const map = (await find(c.req.param('mapId')!))!;
      const user = (c as Context<MapEnv>).get('user');
      const owner = map.owner === user?.id;
      let peer: Peer;
      let leave = () => {};
      let ping: NodeJS.Timeout;
      const end = () => {
        clearInterval(ping);
        leave();
      };
      return {
        onOpen(_event, socket) {
          peer = {
            owner,
            send: (event, data) => socket.send(JSON.stringify({ event, data })),
            close: () => {
              end();
              socket.close(CLOSED, 'closed');
            },
          };
          leave = hub.join(map.id, peer);
          ping = setInterval(() => peer.send('ping', null), PING_MS);
        },
        onMessage(event) {
          if (!owner) return;
          let body: unknown;
          try {
            body = JSON.parse(String(event.data));
          } catch {
            return;
          }
          hub.send(map.id, 'presence', { user: { id: user!.id, name: user!.name }, ...presenceOf(body) }, peer);
        },
        onClose: end,
      };
    }),
  );

  return routes;
}
