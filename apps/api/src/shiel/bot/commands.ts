// The slash commands.
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  EmbedBuilder,
  MessageFlags,
  SlashCommandBuilder,
  type ChatInputCommandInteraction,
} from 'discord.js';
import { unixSeconds } from '../market.ts';
import { register } from '../store.ts';
import { config, EMBED_COLOR, pool } from './context.ts';
import { replyPaged } from './pages.ts';
import { published } from './worker.ts';

// Both leave room under Discord's limits: of an embed's description and of a field.
const COUPONS_PER_PAGE = 20;
const LOTS_PER_PAGE = 10;

const embed = (title: string) => new EmbedBuilder().setColor(EMBED_COLOR).setTitle(title);

const chunks = <T>(list: T[], size: number): T[][] =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

type Command = { name: string; description: string; run(interaction: ChatInputCommandInteraction): Promise<unknown> };

export const COMMANDS: Command[] = [
  {
    name: 'about',
    description: 'Информация о проекте',
    run(interaction) {
      const site = new ButtonBuilder().setLabel('Сайт').setStyle(ButtonStyle.Link).setURL(config.siteUrl);
      const about = embed('О проекте').setDescription(
        'Бот для отслеживания регистрации редких предметов на аукционе Black Desert Online. ' +
          'Поддерживает только русскоговорящий регион.',
      );
      return interaction.reply({
        embeds: [about],
        components: [new ActionRowBuilder<ButtonBuilder>().addComponents(site)],
      });
    },
  },
  {
    name: 'coupons',
    description: 'Вывести доступные купоны',
    async run(interaction) {
      const { coupons } = await published();
      if (!coupons.length) return interaction.reply('Нет доступных купонов!');
      const pages = chunks(coupons, COUPONS_PER_PAGE).map((chunk) =>
        embed('Купоны')
          .setURL(config.couponsUrl)
          .setDescription(chunk.map((code) => '```' + code + '```').join('\n')),
      );
      return replyPaged(interaction, pages);
    },
  },
  {
    name: 'queue',
    description: 'Вывести текущую очередь аукциона',
    async run(interaction) {
      const { lots, updated } = await published();
      if (!lots.length) return interaction.reply('Очередь аукциона пуста.');
      const pages = chunks(lots, LOTS_PER_PAGE).map((chunk) =>
        embed('Очередь аукциона')
          .setTimestamp(updated)
          .addFields(
            { name: 'Ур.', value: chunk.map((lot) => lot.lvl).join('\n'), inline: true },
            { name: 'Название', value: chunk.map((lot) => lot.name).join('\n'), inline: true },
            {
              name: 'Время размещения',
              value: chunk.map((lot) => `<t:${unixSeconds(lot.time)}:R>`).join('\n'),
              inline: true,
            },
          ),
      );
      return replyPaged(interaction, pages);
    },
  },
  {
    name: 'ping',
    description: 'Проверить работоспособность',
    run(interaction) {
      return interaction.reply({
        content: `Pong 🏓! Задержка: ${Math.round(interaction.client.ws.ping)}ms.`,
        flags: MessageFlags.Ephemeral,
      });
    },
  },
  {
    name: 'settings',
    description: 'Настроить уведомления',
    async run(interaction) {
      await interaction.deferReply({ flags: MessageFlags.Ephemeral });
      await register(pool, interaction.user.id);
      return interaction.editReply(
        `Войдите через Discord и настройте уведомления: ${new URL('/ru/shiel/settings', config.siteUrl)}`,
      );
    },
  },
];

export const definitions = () =>
  COMMANDS.map(({ name, description }) => new SlashCommandBuilder().setName(name).setDescription(description).toJSON());
