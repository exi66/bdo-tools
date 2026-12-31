import { serve } from '@hono/node-server';
import { createApp } from './app.ts';
import { createAuth, createPool } from './auth.ts';
import { loadAuthConfig } from './config.ts';

const config = loadAuthConfig();
const pool = createPool(process.env.DATABASE_URL);
const app = createApp(config, pool, createAuth(config, pool));

if (!config.discord) console.log('no DISCORD_CLIENT_ID and DISCORD_CLIENT_SECRET, signing in is off');
const server = serve({ fetch: app.fetch, port: config.port }, () => console.log(`auth listens on ${config.port}`));

for (const signal of ['SIGINT', 'SIGTERM'] as const) process.once(signal, () => server.close(() => void pool.end()));
