import { eq, request } from './request';
import { GuildHolding } from './schemas';

export async function getGuildHoldings(region: string) {
  return (await request(GuildHolding, 'guild_holdings', { region: eq(region), order: 'name.asc' })).rows;
}
