// New coupons and new lots in the registration queue are sent to their subscribers. The umaru collector
// publishes them; this only looks at what it has published.
import { ActivityType, EmbedBuilder, type Client } from 'discord.js';
import { markSent, unsent } from '../../alerts.ts';
import { newLots, unixSeconds, type Lot } from '../market.ts';
import { couponSubscribers, itemSubscribers, snapshots } from '../store.ts';
import { config, EMBED_COLOR, pool } from './context.ts';
import { sendDirect } from './notify.ts';

const INTERVAL_MS = 15_000;
/** How often the collector reads the sources; for the line under the bot's name. */
const COLLECT_MS = 60_000;

/** What was published last, for the commands. */
export async function published() {
  const { coupons, queue } = await snapshots(pool);
  return {
    coupons: (coupons?.data ?? []) as string[],
    lots: (queue?.data ?? []) as Lot[],
    updated: queue?.updatedAt ?? null,
  };
}

// null until something is read: that is only remembered, or every restart would announce it all again.
let coupons: string[] | null = null;
let lots: Lot[] | null = null;

async function announceCoupons(client: Client, codes: string[]): Promise<void> {
  const fresh = coupons ? codes.filter((code) => !coupons!.includes(code)) : [];
  coupons = codes;
  if (!fresh.length) return;
  const embed = new EmbedBuilder()
    .setColor(EMBED_COLOR)
    .setTitle('Купоны')
    .setURL(config.couponsUrl)
    .setTimestamp(new Date())
    .setDescription(fresh.map((code) => '```' + code + '```').join('\n'));
  await sendDirect(client, await couponSubscribers(pool), () => ({ embeds: [embed] }));
}

async function announceLots(client: Client, now: Lot[]): Promise<void> {
  const fresh = lots ? newLots(lots, now) : [];
  lots = now;
  for (const lot of fresh) {
    await sendDirect(client, await itemSubscribers(pool, lot.id, lot.lvl), (user) => ({
      content:
        `${user}, лот «**${lot.name}**» зарегистрирован на аукционе ` +
        `за ${lot.price.toLocaleString('ru-RU')}. Время размещения <t:${unixSeconds(lot.time)}:R>`,
    }));
  }
}

/** What the collectors want the admins to know. One that reached nobody is tried again. */
async function announceAlerts(client: Client): Promise<void> {
  for (const { key, message } of await unsent(pool)) {
    const sent = await sendDirect(client, [...config.admins], () => ({ content: message }));
    if (sent) await markSent(pool, key);
  }
}

async function check(client: Client<true>): Promise<void> {
  await announceAlerts(client);
  const { coupons: codes, queue } = await snapshots(pool);
  if (queue) {
    const next = new Date(queue.updatedAt.getTime() + COLLECT_MS).toLocaleTimeString('ru-RU');
    client.user.setPresence({ activities: [{ name: `проверка аукциона в ${next}`, type: ActivityType.Playing }] });
  }
  if (codes) await announceCoupons(client, codes.data as string[]);
  if (queue) await announceLots(client, queue.data as Lot[]);
}

export function startWorkers(client: Client<true>): NodeJS.Timeout {
  // A round is skipped while the previous one still runs: two would announce the same things.
  let running = false;
  const round = async () => {
    if (running) return;
    running = true;
    try {
      await check(client);
    } catch (error) {
      console.error('umaru notifications:', error);
    } finally {
      running = false;
    }
  };
  void round();
  return setInterval(() => void round(), INTERVAL_MS);
}
