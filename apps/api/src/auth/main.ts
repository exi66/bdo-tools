import { serve } from '@hono/node-server';
import { WebSocketServer } from 'ws';
import { createApp } from './app.ts';
import { createAuth, createPool } from './auth.ts';
import { loadAuthConfig } from './config.ts';
import { reportCrashes } from '../report.ts';

reportCrashes('auth');
const config = loadAuthConfig();
const pool = createPool(process.env.DATABASE_URL);
const app = createApp(config, pool, createAuth(config, pool));

if (!config.discord) console.log('no DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET, signing in is off');
// Only the live connections of maps are sockets, and what they are sent is small.
const sockets = new WebSocketServer({ noServer: true, maxPayload: 4096 });
const server = serve({ fetch: app.fetch, port: config.port, websocket: { server: sockets } }, () =>
  console.log(`auth listens on ${config.port}`),
);

for (const signal of ['SIGINT', 'SIGTERM'] as const)
  process.once(signal, () => {
    // An open socket would keep the server from closing.
    for (const socket of sockets.clients) socket.terminate();
    server.close(() => void pool.end());
  });
