// What the commands and the workers share. Set once by main.ts.
import { EmbedBuilder } from 'discord.js';
import pg from 'pg';

export const EMBED_COLOR = 2829617;

export const embed = (title: string) => new EmbedBuilder().setColor(EMBED_COLOR).setTitle(title);

export const config = {
  token: process.env.DISCORD_TOKEN ?? '',
  /** Discord ids that have every permission. */
  admins: new Set(
    (process.env.ADMIN_DISCORD_IDS ?? '')
      .split(',')
      .map((id) => id.trim())
      .filter(Boolean),
  ),
  siteUrl: new URL(process.env.FRONT_URL || 'http://localhost:5173').origin,
  /** The page the coupons are from, linked in the messages about them. */
  couponsUrl: process.env.COUPONS_URL ?? '',
};

export const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 5 });
