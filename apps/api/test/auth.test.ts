// Needs TEST_DATABASE_URL pointing at a migrated database. Sessions are faked, the database is real.
import assert from 'node:assert/strict';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { AdminSeasons, FavoriteReplays, Me, ReplayFile } from '../../web/src/lib/api/schemas.ts';
import { createApp } from '../src/auth/app.ts';
import { misplacedFiles } from '../src/collector/store/tracks.ts';
import { createAuth, createPool } from '../src/auth/auth.ts';
import { loadAuthConfig } from '../src/auth/config.ts';
import { cardOf, playersNamed, playersOfDiscord } from '../src/umaru/bot/players.ts';
import names from '../src/umaru/bot/names.json' with { type: 'json' };
import site from '../../web/src/messages/ru.json' with { type: 'json' };

const url = process.env.TEST_DATABASE_URL;

test('Better Auth works on its schema', { skip: !url && 'no database' }, async () => {
  process.env.BETTER_AUTH_SECRET = 'test-secret-9f3k2m7q1x8v4b6n0c5z2l7p';
  process.env.DISCORD_CLIENT_ID = 'id';
  process.env.DISCORD_CLIENT_SECRET = 'secret';
  const config = loadAuthConfig();
  const pool = createPool(url);
  try {
    const app = createApp(config, pool, createAuth(config, pool));
    const signIn = await app.request(`${config.url}/api/auth/sign-in/social`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: config.frontUrl },
      body: JSON.stringify({ provider: 'discord', callbackURL: config.frontUrl }),
    });
    assert.equal(signIn.status, 200);
    const target = new URL(((await signIn.json()) as { url: string }).url);
    assert.equal(target.hostname, 'discord.com');
    assert.equal(target.searchParams.get('redirect_uri'), `${config.url}/api/auth/callback/discord`);
    assert.equal((await app.request(`${config.url}/api/me`)).status, 401);
  } finally {
    await pool.end();
  }
});

test("the bot's names of classes are the site's", () => {
  assert.deepEqual(names, { classes: site.classes, stances: site.stances });
});

test('a player link is claimed and confirmed', { skip: !url && 'no database' }, async () => {
  process.env.ADMIN_DISCORD_IDS = 'boss-discord';
  const config = loadAuthConfig();
  const pool = createPool(url);
  try {
    for (const id of ['ann', 'bob', 'boss']) {
      await pool.query(
        `insert into auth."user" (id, name, email, "emailVerified") values ($1, $1, $1 || '@test', true)`,
        [id],
      );
      await pool.query(
        `insert into auth.account (id, "accountId", "providerId", "userId", "updatedAt") values ($1, $1 || '-discord', 'discord', $1, now())`,
        [id],
      );
    }
    await pool.query(`insert into private.region (code) values ('LT') on conflict do nothing`);
    await pool.query(
      `insert into private.player (region_id, user_no, nickname)
       select id, 42, 'Somebody' from private.region where code = 'LT'`,
    );

    // The session is whoever the x-user header names.
    const app = createApp(config, pool, {
      handler: async () => new Response(null),
      api: {
        getSession: async ({ headers }) => {
          const id = headers.get('x-user');
          return id ? { user: { id, name: id } } : null;
        },
      },
    });
    const call = (user: string, method: string, path: string, body?: unknown, origin = config.frontUrl) =>
      app.request(path, {
        method,
        headers: { 'x-user': user, origin, 'content-type': 'application/json' },
        ...(body !== undefined && { body: JSON.stringify(body) }),
      });
    // Queueing a replay is a right of its own, which admins have.
    assert.equal((await call('ann', 'POST', '/api/admin/replays/999999')).status, 403);
    assert.equal((await call('boss', 'POST', '/api/admin/replays/999999')).status, 404);
    // Parsed with the site's own schema, so that the two cannot drift apart.
    const links = async (user: string) => Me.parse(await (await call(user, 'GET', '/api/me')).json()).links;

    assert.equal((await call('ann', 'PUT', '/api/me/links/LT', { userNo: '42' }, 'https://evil.example')).status, 403);
    assert.equal((await call('ann', 'PUT', '/api/me/links/LT', { userNo: 'x' })).status, 400);
    assert.equal((await call('ann', 'PUT', '/api/me/links/LT', { userNo: '7' })).status, 404);
    assert.equal((await call('ann', 'PUT', '/api/me/links/LT', { userNo: '42' })).status, 204);
    assert.equal((await call('bob', 'PUT', '/api/me/links/LT', { userNo: '42' })).status, 204);
    assert.equal((await links('ann'))[0]!.verified, false);
    const claims = (await (await call('boss', 'GET', '/api/admin/links')).json()) as {
      links: { userId: string; discordId: string }[];
    };
    assert.equal(claims.links.find((l) => l.userId === 'ann')?.discordId, 'ann-discord');

    assert.equal((await call('ann', 'POST', '/api/admin/links/ann/LT/verify')).status, 403);
    assert.equal((await call('boss', 'POST', '/api/admin/links/ann/LT/verify')).status, 204);
    assert.equal((await call('boss', 'POST', '/api/admin/links/bob/LT/verify')).status, 409);
    assert.equal((await links('ann'))[0]!.verified, true);
    const whose = (await (await call('boss', 'GET', '/api/admin/links?region=LT&userNo=42')).json()) as {
      links: { userId: string }[];
    };
    assert.deepEqual(
      whose.links.map((l) => l.userId),
      ['ann', 'bob'],
    );
    assert.equal((await call('ann', 'GET', '/api/admin/links?region=LT&userNo=42')).status, 403);
    // Claiming the same player again keeps the confirmation.
    assert.equal((await call('ann', 'PUT', '/api/me/links/LT', { userNo: '42' })).status, 204);
    assert.equal((await links('ann'))[0]!.verified, true);
    assert.equal((await call('bob', 'PUT', '/api/me/links/LT', { userNo: '42' })).status, 409);

    // What the bot tells: a confirmed link, unless its owner hides from others.
    const somebody = { region: 'LT', userNo: '42', nickname: 'Somebody' };
    assert.deepEqual(await playersOfDiscord(pool, 'ann-discord', false), [somebody]);
    assert.deepEqual(await playersOfDiscord(pool, 'bob-discord', false), []);
    assert.equal((await call('ann', 'PUT', '/api/me/discord', { hidden: 'yes' })).status, 400);
    assert.equal((await call('ann', 'PUT', '/api/me/discord', { hidden: true })).status, 204);
    assert.equal(Me.parse(await (await call('ann', 'GET', '/api/me')).json()).hideInDiscord, true);
    assert.deepEqual(await playersOfDiscord(pool, 'ann-discord', false), []);
    assert.deepEqual(await playersOfDiscord(pool, 'ann-discord', true), [somebody]);
    assert.equal((await call('ann', 'PUT', '/api/me/discord', { hidden: false })).status, 204);
    assert.deepEqual(await playersNamed(pool, 'SOMEBODY'), [somebody]);
    assert.equal(await cardOf(pool, somebody), null);

    assert.equal((await call('ann', 'DELETE', '/api/me/links/LT')).status, 204);
    assert.deepEqual(await links('ann'), []);

    // Seasons, in a region no other test uses.
    const seasons = async () =>
      AdminSeasons.parse(await (await call('boss', 'GET', '/api/admin/seasons')).json()).seasons.filter(
        (s) => s.region === 'LT',
      );
    const season = {
      region: 'LT',
      name: 'One',
      type: 'group',
      startsAt: '2026-01-01T00:00:00Z',
      endsAt: '2026-02-01T00:00:00Z',
    };
    const create = (changes: object) => call('boss', 'POST', '/api/admin/seasons', { ...season, ...changes });
    await pool.query(`delete from private.season where region_id = (select id from private.region where code = 'LT')`);
    assert.equal((await call('ann', 'POST', '/api/admin/seasons', season)).status, 403);
    assert.equal((await create({ endsAt: season.startsAt })).status, 400);
    assert.equal((await create({ type: 'unheard-of' })).status, 404);
    assert.equal((await create({})).status, 201);
    assert.equal((await create({ startsAt: '2026-03-01T00:00:00Z', endsAt: '2026-04-01T00:00:00Z' })).status, 409);
    assert.equal((await create({ name: 'Two' })).status, 409);
    const [one] = await seasons();
    assert.equal(
      (await call('boss', 'PUT', `/api/admin/seasons/${one!.id}`, { ...season, name: 'First', type: 'solo' })).status,
      204,
    );
    assert.deepEqual(
      (await seasons()).map((s) => [s.name, s.type]),
      [['First', 'solo']],
    );
    assert.equal((await call('boss', 'DELETE', `/api/admin/seasons/${one!.id}`)).status, 204);
    assert.equal((await call('boss', 'DELETE', `/api/admin/seasons/${one!.id}`)).status, 404);
    assert.deepEqual(await seasons(), []);
  } finally {
    await pool.end();
  }
});

test(
  'a replay file is downloaded by anyone and kept by a few favourites',
  { skip: !url && 'no database' },
  async () => {
    const config = loadAuthConfig();
    const pool = createPool(url);
    const dir = await mkdtemp(join(tmpdir(), 'replays-'));
    try {
      await pool.query(
        `insert into auth."user" (id, name, email, "emailVerified") values ('keeper', 'keeper', 'keeper@test', true)`,
      );
      await pool.query(`insert into private.region (code) values ('FV') on conflict do nothing`);
      const path = join(dir, '1.repz');
      await writeFile(path, 'replay');
      const ids: string[] = [];
      for (let n = 1; n <= 6; n++) {
        const { rows } = await pool.query(
          `insert into private.match (region_id, record_no) select id, $1 from private.region where code = 'FV'
         returning id`,
          [n],
        );
        ids.push(rows[0].id);
        await pool.query(
          `insert into private.match_fetch (match_id, source_player_id, replay_path)
         select $1, id, $2 from private.player limit 1`,
          [rows[0].id, path],
        );
      }
      const app = createApp(config, pool, {
        handler: async () => new Response(null),
        api: {
          getSession: async ({ headers }) => {
            const id = headers.get('x-user');
            return id ? { user: { id, name: id } } : null;
          },
        },
      });
      const call = (method: string, path: string, user = 'keeper') =>
        app.request(path, { method, headers: { ...(user && { 'x-user': user }), origin: config.frontUrl } });
      const state = async (id: string) => ReplayFile.parse(await (await call('GET', `/api/replays/${id}`)).json());

      const file = await call('GET', `/api/replays/${ids[0]}/file`, '');
      assert.equal(file.headers.get('content-disposition'), 'attachment; filename="FV_1.repz"');
      assert.equal(await file.text(), 'replay');
      assert.equal((await call('GET', '/api/replays/999999/file')).status, 404);
      // Without a file here the CDN's is given.
      await pool.query(`update private.match set download_url = 'https://cdn.example/6.repz' where id = $1`, [ids[5]]);
      await pool.query('update private.match_fetch set replay_path = null where match_id = $1', [ids[5]]);
      const moved = await call('GET', `/api/replays/${ids[5]}/file`, '');
      assert.equal(moved.headers.get('location'), 'https://cdn.example/6.repz');
      assert.deepEqual(await state(ids[5]!), { available: true, saved: false, favorite: false, until: null });

      assert.equal((await call('PUT', `/api/me/replays/${ids[0]}`, '')).status, 401);
      assert.notEqual((await state(ids[0]!)).until, null);
      for (const id of ids.slice(0, 5)) assert.equal((await call('PUT', `/api/me/replays/${id}`)).status, 204);
      assert.equal((await call('PUT', `/api/me/replays/${ids[0]}`)).status, 204, 'kept already');
      await pool.query('update private.match_fetch set replay_path = $2 where match_id = $1', [ids[5], path]);
      assert.equal((await call('PUT', `/api/me/replays/${ids[5]}`)).status, 409, 'no room for a sixth');
      assert.deepEqual(await state(ids[0]!), { available: true, saved: true, favorite: true, until: null });
      // The rotation takes the favourites to their folder: all that are outside it, and nothing else.
      const misplaced = async (prefix: string) =>
        (await misplacedFiles(pool, prefix)).map((f) => f.matchId).filter((id) => ids.includes(id));
      assert.equal((await misplaced('/nowhere/')).length, 5);
      assert.deepEqual(await misplaced(path), [ids[5]], 'inside the folder: the one nobody keeps');
      const mine = FavoriteReplays.parse(await (await call('GET', '/api/me/replays')).json());
      assert.equal(mine.replays.length, 5);
      assert.equal((await call('DELETE', `/api/me/replays/${ids[0]}`)).status, 204);
      assert.equal((await state(ids[0]!)).favorite, false);
    } finally {
      // The store's test expects to find only its own matches.
      await pool.query(`delete from private.match where region_id = (select id from private.region where code = 'FV')`);
      await rm(dir, { recursive: true, force: true });
      await pool.end();
    }
  },
);
