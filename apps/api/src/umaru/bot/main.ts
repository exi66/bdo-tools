// The Discord bot of umaru, a process of its own like the collector.
import { ActivityType, Client, Events, GatewayIntentBits, MessageFlags, Partials } from 'discord.js';
import { everyone } from '../store.ts';
import { discordCan } from '../../auth/permissions.ts';
import { report, reportCrashes } from '../../report.ts';
import { COMMANDS, definitions } from './commands.ts';
import { config, pool } from './context.ts';
import { sendDirect } from './notify.ts';
import { startWorkers } from './worker.ts';

/** `!say text` from an owner goes to every user, «@user» replaced with their mention. Not a slash command. */
const SAY = /^!s(?:ay)?\s+([\s\S]+)$/i;

reportCrashes('bot');
if (!config.token) throw new Error('DISCORD_TOKEN is not set');

const client = new Client({
  intents: [
    GatewayIntentBits.Guilds,
    GatewayIntentBits.GuildMessages,
    GatewayIntentBits.MessageContent,
    GatewayIntentBits.DirectMessages,
  ],
  // Without it messages of a direct chat are not received.
  partials: [Partials.Channel],
  presence: { activities: [{ name: '/settings', type: ActivityType.Playing }], status: 'online' },
});

let timer: NodeJS.Timeout | undefined;
client.once(Events.ClientReady, (ready) => {
  console.log(`umaru: logged in as ${ready.user.tag}`);
  // The set is written whole, so that removed commands disappear.
  ready.application.commands.set(definitions()).catch((error: unknown) => report('umaru commands', error));
  timer = startWorkers(ready);
});

client.on(Events.InteractionCreate, (interaction) => {
  if (!interaction.isChatInputCommand()) return;
  const command = COMMANDS.find((c) => c.name === interaction.commandName);
  command?.run(interaction).catch((error: unknown) => {
    void report(`umaru /${command.name}`, error);
    const answer = { content: 'Не удалось выполнить команду :(', flags: MessageFlags.Ephemeral } as const;
    void (interaction.deferred || interaction.replied ? interaction.followUp(answer) : interaction.reply(answer)).catch(
      () => null,
    );
  });
});

client.on(Events.MessageCreate, (message) => {
  const text = SAY.exec(message.content)?.[1];
  if (!text) return;
  void (async () => {
    if (!(await discordCan(pool, config.admins, message.author.id, 'umaru.say'))) return;
    const sent = await sendDirect(client, await everyone(pool), (user) => ({
      content: text.replaceAll('@user', `${user}`),
    }));
    await message.reply(`Отправлено: ${sent}`);
  })().catch((error: unknown) => report('umaru say', error));
});

for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(timer);
    void Promise.allSettled([client.destroy(), pool.end()]).then(() => process.exit(0));
  });
}

await client.login(config.token);
