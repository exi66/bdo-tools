import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ShielMarket, ShielSettings } from '../../web/src/lib/api/schemas.ts';
import { createApp } from '../src/auth/app.ts';
import { createPool } from '../src/auth/auth.ts';
import { loadAuthConfig } from '../src/auth/config.ts';
import { transform, type SourceItem } from '../src/shiel/catalog.ts';
import { newLots, parseCoupons, parseWaitList } from '../src/shiel/market.ts';
import { couponSubscribers, itemSubscribers, parseItems, publish } from '../src/shiel/store.ts';

const url = process.env.TEST_DATABASE_URL;

test('coupons are the codes of 12 or 16 characters, once each', () => {
  const html = `<strong>ABCDEF123456</strong><strong><em>abcdef123456</em></strong>
    <strong>ABCD1234EFGH5678</strong><strong>Внимание!</strong><strong>SHORT1</strong><strong>WITH!BANG123</strong>`;
  assert.deepEqual(parseCoupons(html), ['ABCDEF123456', 'ABCD1234EFGH5678', 'WITH!BANG123']);
});

test('only lots that were not there before are new', () => {
  assert.deepEqual(parseWaitList(null), []);
  const lot = (time: number) => ({ mainKey: 10, chooseKey: 20, _pricePerOne: 5, _waitEndTime: time, name: 'x' });
  const before = parseWaitList({ _waitList: [lot(1)] });
  const now = parseWaitList({ _waitList: [lot(1), lot(2)] });
  assert.deepEqual(
    newLots(before, now).map((l) => l.time),
    [2],
  );
});

test('the catalogue keeps rare items at rare levels', () => {
  const item = (changes: Partial<SourceItem>, levels: number[]): SourceItem => ({
    name: 'x',
    main_category: 1,
    sub_category: 1,
    main_key: 1,
    grade: 3,
    img: 'Icon/A.webp',
    sub_items: levels.map((sub_key) => ({ sub_key })),
    ...changes,
  });
  const result = transform([
    item({ main_key: 2 }, [19, 20]),
    item({ main_key: 1, main_category: 20 }, [3, 5, 4]),
    item({ main_key: 3, grade: 1 }, [20]),
  ]);
  assert.deepEqual(
    result.map((r) => [r.id, r.lvl]),
    [
      [2, 20],
      [1, 4],
      [1, 5],
    ],
  );
  assert.equal(result[0]!.icon, 'icon/a.webp');
});

test('a list of items is checked', () => {
  assert.deepEqual(
    parseItems([
      { id: 1, lvl: 20 },
      { id: 1, lvl: 20, extra: true },
    ]),
    [{ id: 1, lvl: 20 }],
  );
  for (const bad of [undefined, {}, [null], [{ id: '1', lvl: 1 }], [{ id: 1 }], [{ id: 1.5, lvl: 1 }]])
    assert.equal(parseItems(bad), null);
  assert.equal(parseItems([{ id: 1, lvl: 101 }]), null);
  assert.equal(
    parseItems(
      [
        { id: 1, lvl: 1 },
        { id: 2, lvl: 1 },
      ],
      1,
    ),
    null,
  );
});

test('a user sets their notifications', { skip: !url && 'no database' }, async () => {
  process.env.BETTER_AUTH_SECRET = 'test-secret-9f3k2m7q1x8v4b6n0c5z2l7p';
  const config = loadAuthConfig();
  const pool = createPool(url);
  try {
    await pool.query(
      `insert into auth."user" (id, name, email, "emailVerified") values ('sue', 'sue', 'sue@test', true)`,
    );
    await pool.query(
      `insert into auth.account (id, "accountId", "providerId", "userId", "updatedAt")
       values ('sue', 'sue-discord', 'discord', 'sue', now())`,
    );
    const app = createApp(
      config,
      pool,
      {
        handler: async () => new Response(null),
        api: {
          getSession: async ({ headers }) => (headers.get('x-user') ? { user: { id: 'sue', name: 'sue' } } : null),
        },
      },
      async () => [{ id: 7, lvl: 20, name: 'x', icon: 'x', grade: 3 }],
    );
    const put = (body: unknown, origin = config.frontUrl) =>
      app.request('/api/me/shiel', {
        method: 'PUT',
        headers: { 'x-user': 'sue', origin, 'content-type': 'application/json' },
        body: JSON.stringify(body),
      });
    const get = async () =>
      ShielSettings.parse(await (await app.request('/api/me/shiel', { headers: { 'x-user': 'sue' } })).json());

    assert.equal((await app.request('/api/me/shiel')).status, 401);
    assert.deepEqual(await get(), { notifyCoupons: false, notifyQueue: false, items: [] });
    assert.equal((await put({ notifyQueue: true }, 'https://evil.example')).status, 403);
    assert.equal((await put({ notifyQueue: 1 })).status, 400);
    assert.equal((await put({ items: [{ id: 8, lvl: 20 }] })).status, 400);
    assert.equal((await put({ items: [{ id: 7, lvl: 20 }] })).status, 200);
    assert.deepEqual(await itemSubscribers(pool, 7, 20), []);
    assert.equal((await put({ notifyQueue: true })).status, 200);
    assert.deepEqual(await get(), { notifyCoupons: false, notifyQueue: true, items: [{ id: 7, lvl: 20 }] });
    assert.deepEqual(await itemSubscribers(pool, 7, 20), ['sue-discord']);
    assert.deepEqual(await couponSubscribers(pool), []);

    // What the bot saw is open to everyone.
    const market = async () => ShielMarket.parse(await (await app.request('/api/shiel/market')).json());
    assert.deepEqual(await market(), { coupons: null, queue: null });
    await publish(pool, 'coupons', ['ABCDEF123456']);
    await publish(
      pool,
      'queue',
      parseWaitList({ _waitList: [{ mainKey: 7, chooseKey: 20, _pricePerOne: 5, _waitEndTime: 1, name: 'x' }] }),
    );
    await publish(pool, 'coupons', ['WITH!BANG123']);
    const seen = await market();
    assert.deepEqual(seen.coupons?.data, ['WITH!BANG123']);
    assert.equal(seen.queue?.data[0]?.price, 5);
  } finally {
    await pool.end();
  }
});
