// The access rules and the limits of maps, against a real database. Sessions are faked.
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { serve } from '@hono/node-server';
import { WebSocketServer } from 'ws';
import { AdminRoles, AdminUsers, Me, Permission } from '../../web/src/lib/api/schemas.ts';
import { createApp } from '../src/auth/app.ts';
import { createPool } from '../src/auth/auth.ts';
import { loadAuthConfig } from '../src/auth/config.ts';
import { PERMISSIONS } from '../src/auth/permissions.ts';

const url = process.env.TEST_DATABASE_URL;

test('maps are the owner’s to change and, by link, anybody’s to watch', { skip: !url && 'no database' }, async () => {
  process.env.BETTER_AUTH_SECRET = 'test-secret-9f3k2m7q1x8v4b6n0c5z2l7p';
  process.env.ADMIN_DISCORD_IDS = 'chief-discord';
  const config = loadAuthConfig();
  const pool = createPool(url);
  try {
    for (const id of ['chief', 'kim', 'lee']) {
      await pool.query(
        `insert into auth."user" (id, name, email, "emailVerified") values ($1, $1, $1 || '@test', true)`,
        [id],
      );
      await pool.query(
        `insert into auth.account (id, "accountId", "providerId", "userId", "updatedAt")
         values ($1, $1 || '-discord', 'discord', $1, now())`,
        [id],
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
    const call = (user: string, method: string, path: string, body?: unknown, origin = config.frontUrl) =>
      app.request(path, {
        method,
        headers: {
          'x-user': user,
          origin,
          ...(!(body instanceof FormData) && { 'content-type': 'application/json' }),
        },
        ...(body !== undefined && { body: body instanceof FormData ? body : JSON.stringify(body) }),
      });
    const object = (images: string[] = [], size = 10, remove: string[] = []) => {
      const form = new FormData();
      form.set('object', JSON.stringify({ kind: 'marker', data: { x: 1, y: 2 }, title: 'a' }));
      form.set('remove', JSON.stringify(remove));
      for (const id of images)
        form.append('images', new File([new Uint8Array(size)], `${id}.png`, { type: 'image/png' }));
      return form;
    };

    assert.deepEqual(Permission.options, [...PERMISSIONS]);
    const me = async (user: string) => Me.parse(await (await call(user, 'GET', '/api/me')).json()).permissions;
    assert.deepEqual(await me('chief'), [...PERMISSIONS]);
    assert.equal((await call('kim', 'PUT', '/api/admin/users/kim/roles/cartographer')).status, 403);
    assert.equal((await call('chief', 'PUT', '/api/admin/users/kim/roles/cartographer')).status, 204);
    assert.equal((await call('chief', 'PUT', '/api/admin/users/kim/roles/nothing')).status, 404);
    assert.deepEqual(await me('kim'), ['maps.extra']);

    // A role opens its own part of the admin API and no other.
    const judge = { name: 'Judge', permissions: ['links.manage'] };
    assert.equal((await call('chief', 'PUT', '/api/admin/roles/judge', judge)).status, 204);
    assert.equal((await call('chief', 'PUT', '/api/admin/roles/admin', judge)).status, 400);
    assert.equal((await call('chief', 'DELETE', '/api/admin/roles/admin')).status, 400);
    assert.equal((await call('chief', 'PUT', '/api/admin/users/lee/roles/judge')).status, 204);
    assert.equal((await call('lee', 'GET', '/api/admin/links')).status, 200);
    assert.equal((await call('lee', 'GET', '/api/admin/roles')).status, 403);
    assert.equal((await call('lee', 'GET', '/api/admin/seasons')).status, 403);
    assert.equal((await call('chief', 'PUT', '/api/admin/roles/judge', { ...judge, permissions: [] })).status, 204);
    assert.equal((await call('lee', 'GET', '/api/admin/links')).status, 403);

    const { roles } = AdminRoles.parse(await (await call('chief', 'GET', '/api/admin/roles')).json());
    assert.deepEqual(roles.map((role) => role.slug).sort(), ['admin', 'cartographer', 'judge']);
    const { users } = AdminUsers.parse(await (await call('chief', 'GET', '/api/admin/users')).json());
    assert.deepEqual(users.find((user) => user.userId === 'kim')?.roles, ['cartographer']);
    assert.equal((await call('chief', 'DELETE', '/api/admin/roles/judge')).status, 204);

    assert.equal((await call('', 'POST', '/api/maps', {})).status, 401);
    assert.equal((await call('kim', 'POST', '/api/maps', {}, 'https://evil.example')).status, 403);
    const { id } = (await (await call('kim', 'POST', '/api/maps', { title: 'one' })).json()) as { id: string };
    const map = `/api/maps/${id}`;
    const marker = `${map}/objects/aaaaaaaaaaaaaaa`;

    assert.equal((await call('kim', 'PUT', marker, object(['img1']))).status, 200);
    assert.equal((await call('lee', 'PUT', marker, object())).status, 404);
    assert.equal((await call('kim', 'PUT', marker, object(['a', 'b', 'c', 'd', 'e']))).status, 400);
    assert.equal((await call('kim', 'PUT', marker, object(['big'], 2 * 1024 * 1024 + 1))).status, 400);
    const changed = (await (await call('kim', 'PUT', marker, object(['img2'], 10, ['img1']))).json()) as {
      images: string[];
    };
    assert.deepEqual(changed.images, ['img2']);

    // Everybody has 50 MB for their maps, the cartographer ten times that.
    const space = async (user: string) =>
      (await (await call(user, 'GET', '/api/maps')).json()) as { used: number; limit: number };
    assert.equal((await space('lee')).limit, 50 * 1024 * 1024);
    assert.equal((await space('kim')).limit, 500 * 1024 * 1024);
    assert.ok((await space('kim')).used > 10);
    const own = (await (await call('lee', 'POST', '/api/maps', {})).json()) as { id: string };
    const heavy = `/api/maps/${own.id}/objects/bbbbbbbbbbbbbbb`;
    await pool.query(
      `insert into maps.object (id, map_id, kind, data) values ('ccccccccccccccc', $1, 'marker', '{}')`,
      [own.id],
    );
    await pool.query(
      `insert into maps.image (object_id, id, type, bytes)
       values ('ccccccccccccccc', 'big', 'image/png', convert_to(repeat('a', 50 * 1024 * 1024), 'UTF8'))`,
    );
    const refused = await call('lee', 'PUT', heavy, object(['one']));
    assert.equal(refused.status, 409);
    assert.deepEqual(await refused.json(), { error: 'full' });
    // What adds no weight still goes through.
    assert.equal((await call('lee', 'DELETE', `/api/maps/${own.id}/objects/ccccccccccccccc`)).status, 204);
    assert.equal((await call('lee', 'PUT', heavy, object(['one']))).status, 200);

    // Private: nobody else, not even that it exists.
    for (const user of ['', 'lee']) assert.equal((await call(user, 'GET', map)).status, 404);
    assert.equal((await call('', 'GET', `${marker}/images/img2`)).status, 404);
    assert.equal((await call('kim', 'PUT', map, { visibility: 'link' })).status, 200);
    const read = (await (await call('', 'GET', map)).json()) as { objects: { id: string }[] };
    assert.deepEqual(
      read.objects.map((o) => o.id),
      ['aaaaaaaaaaaaaaa'],
    );
    assert.equal((await call('', 'GET', `${marker}/images/img2`)).status, 200);
    assert.equal((await call('lee', 'PUT', map, { title: 'mine' })).status, 404);
    assert.equal((await call('lee', 'DELETE', marker)).status, 404);

    // The live connection is a real socket, so this part needs a listening server.
    const sockets = new WebSocketServer({ noServer: true });
    const server = serve({ fetch: app.fetch, port: 0, websocket: { server: sockets } });
    await new Promise((resolve) => server.once('listening', resolve));
    const address = server.address() as { port: number };
    const listen = (user: string, origin = config.frontUrl) => {
      // Node's WebSocket takes headers, unlike the browser's.
      const socket = new WebSocket(`ws://127.0.0.1:${address.port}${map}/live`, {
        headers: { 'x-user': user, origin },
      } as unknown as string[]);
      const messages: { event: string; data: any }[] = [];
      let arrived = () => {};
      socket.addEventListener('message', (e) => {
        messages.push(JSON.parse(String(e.data)));
        arrived();
      });
      const closed = new Promise<number>((resolve) => socket.addEventListener('close', (e) => resolve(e.code)));
      return {
        socket,
        closed,
        opened: new Promise<void>((resolve, reject) => {
          socket.addEventListener('open', () => resolve());
          socket.addEventListener('error', () => reject(new Error('not opened')));
        }),
        async until(event: string, data?: unknown) {
          for (;;) {
            const found = messages.find((m) => m.event === event && (data === undefined || m.data === data));
            if (found) return found;
            await new Promise<void>((resolve) => (arrived = resolve));
          }
        },
      };
    };

    try {
      await assert.rejects(listen('kim', 'https://evil.example').opened);
      const author = listen('kim');
      await author.until('watchers', 0);
      const viewer = listen('');
      await viewer.opened;
      await author.until('watchers', 1);
      author.socket.send(JSON.stringify({ x: 1, y: 2, tool: 'pen', junk: 1 }));
      const cursor = (await viewer.until('presence')).data;
      assert.deepEqual([cursor.user.id, cursor.x, cursor.tool, 'junk' in cursor], ['kim', 1, 'pen', false]);
      await call('kim', 'PUT', marker, object());
      assert.equal((await viewer.until('object')).data.record.id, 'aaaaaaaaaaaaaaa');

      // Closing the map closes the viewers' connections, not the owner's.
      await call('kim', 'PUT', map, { visibility: 'private' });
      assert.equal(await viewer.closed, 4004);
      await author.until('map');
      assert.equal(author.socket.readyState, WebSocket.OPEN);
      await assert.rejects(listen('').opened);
      author.socket.close();
      await author.closed;
    } finally {
      for (const socket of sockets.clients) socket.terminate();
      server.close();
    }

    for (let i = 1; i < 10; i++) assert.equal((await call('kim', 'POST', '/api/maps', {})).status, 201);
    assert.equal((await call('kim', 'POST', '/api/maps', {})).status, 409);

    assert.equal((await call('kim', 'DELETE', marker)).status, 204);
    assert.equal((await call('kim', 'DELETE', marker)).status, 404);
    assert.equal((await call('kim', 'DELETE', map)).status, 204);
    assert.equal((await call('kim', 'GET', map)).status, 404);
  } finally {
    await pool.end();
  }
});
