// Once: copies the users and watched items of shiel-bot's SQLite file into the database.
// `DATABASE_URL=... node scripts/import-shiel.ts path/to/app.db`, after the migrations.
import { DatabaseSync } from 'node:sqlite';
import pg from 'pg';
import { save } from '../src/shiel/store.ts';

const file = process.argv[2];
if (!file) throw new Error('give the path of app.db');
const old = new DatabaseSync(file, { readOnly: true });
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL });
try {
  const users = old.prepare('select id, discordId, notifyCoupons, notifyQueue from users').all();
  const items = old.prepare('select distinct itemId as id, lvl from items where userId = ?');
  for (const user of users) {
    await save(pool, String(user.discordId), {
      notifyCoupons: Boolean(user.notifyCoupons),
      notifyQueue: Boolean(user.notifyQueue),
      items: items.all(user.id!).map((item) => ({ id: Number(item.id), lvl: Number(item.lvl) })),
    });
  }
  console.log(`imported ${users.length} users`);
} finally {
  old.close();
  await pool.end();
}
