// The guilds that hold nodes and castles.
import type pg from 'pg';
import type { GuildRow } from '../game.ts';
import { insertMany, regionId, transaction } from './db.ts';

export async function guildAgeMs(pool: pg.Pool, region: string): Promise<number> {
  const { rows } = await pool.query('select guilds_at from private.region where code = $1', [region]);
  return rows[0]?.guilds_at ? Date.now() - rows[0].guilds_at.getTime() : Infinity;
}

/** Takes the whole ranking and replaces what the region's guilds hold. Returns how many hold something. */
export async function saveGuilds(pool: pg.Pool, region: string, list: GuildRow[]): Promise<number> {
  return transaction(pool, async (db) => {
    const rid = await regionId(db, region);
    // A guild may move between two pages while they are read and come twice.
    const holders = new Map(
      list.flatMap((g) => {
        const territories = [g.C_regionKey1, g.C_regionKey2, g.C_regionKey3].filter((key) => key > 0);
        if (!g.C_spotSiegeCount && !territories.length) return [];
        const row = {
          region_id: rid,
          guild_no: g.C_guildNo,
          name: g.C_guildName,
          master: g.C_masterUserNickname,
          members: g.C_memberCount,
          nodes: g.C_spotSiegeCount,
          territories: `{${territories.join()}}`,
        };
        return [[g.C_guildNo, row] as const];
      }),
    );
    await db.query('delete from private.guild_holding where region_id = $1', [rid]);
    await insertMany(db, 'private.guild_holding', [...holders.values()]);
    await db.query('update private.region set guilds_at = now() where id = $1', [rid]);
    return holders.size;
  });
}
