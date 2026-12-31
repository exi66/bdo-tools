// /solare: a player of the Arena of Solare, by a mention, by the family name, or oneself.
import { escapeMarkdown, MessageFlags, type ChatInputCommandInteraction, type EmbedBuilder } from 'discord.js';
import { config, embed, pool } from './context.ts';
import names from './names.json' with { type: 'json' };
import { cardOf, playersNamed, playersOfDiscord, type ClassRow, type Player } from './players.ts';

const CLASSES_SHOWN = 5;

const classTitle = ({ class_id, skill_branch }: ClassRow) => {
  const stances = names.stances;
  // The same rule as the site's: a class with a single stance calls it ascension.
  const awakening = [3, 6, 17, 32, 34].includes(class_id) ? stances.ascension : stances.awakening;
  const stance = skill_branch === 2 ? stances.succession : skill_branch === 1 ? awakening : stances.none;
  return `[${stance}] ${(names.classes as Record<string, string>)[class_id] ?? `#${class_id}`}`;
};

const percent = (part: number, whole: number) => (whole ? `${((100 * part) / whole).toFixed(1)}%` : '—');

async function cardEmbed(player: Player): Promise<EmbedBuilder> {
  const path = `/ru/solare/${player.region.toLowerCase()}/player/${player.userNo}`;
  const message = embed(`${player.nickname} · ${player.region}`).setURL(new URL(path, config.siteUrl).href);
  const card = await cardOf(pool, player);
  if (!card) return message.setDescription('Матчей пока нет.');

  const kills = card.classes.reduce((sum, c) => sum + c.kills, 0);
  const deaths = card.classes.reduce((sum, c) => sum + c.deaths, 0);
  message.addFields(
    { name: 'Место', value: card.place?.toString() ?? '—', inline: true },
    { name: 'Рейтинг', value: card.rating?.toString() ?? '—', inline: true },
    { name: 'Винрейт', value: percent(card.wins, card.wins + card.draws + card.losses), inline: true },
    { name: 'Победы / ничьи / поражения', value: `${card.wins} / ${card.draws} / ${card.losses}`, inline: true },
    { name: 'K/D', value: deaths ? (kills / deaths).toFixed(1) : '—', inline: true },
  );
  if (card.classes.length) {
    const lines = card.classes.slice(0, CLASSES_SHOWN).map((c) => {
      const played = c.wins + c.draws + c.losses;
      return `${classTitle(c)}: ${played} матч., ${percent(c.wins, played)} побед`;
    });
    message.addFields({ name: 'Классы (по собранным матчам)', value: lines.join('\n') });
  }
  return card.season ? message.setFooter({ text: `Сезон ${card.season}` }) : message;
}

export async function solare(interaction: ChatInputCommandInteraction) {
  const family = interaction.options.getString('family')?.trim();
  const user = interaction.options.getUser('user');
  const refuse = (content: string) =>
    interaction.reply({ content, flags: MessageFlags.Ephemeral, allowedMentions: { parse: [] } });
  if (family && user) return refuse('Укажите что-то одно: упоминание или фамилию.');

  const own = !family && (!user || user.id === interaction.user.id);
  const players = family
    ? await playersNamed(pool, family)
    : await playersOfDiscord(pool, user?.id ?? interaction.user.id, own);
  if (!players.length) {
    if (family) return refuse(`Игрок «${escapeMarkdown(family)}» не найден.`);
    if (!own) return refuse(`У ${user} нет привязанного персонажа, или он скрыт.`);
    const link = new URL('/ru/solare/ru/me', config.siteUrl);
    return refuse(`Ваш персонаж не привязан или привязка ещё не подтверждена. Привязать: ${link}`);
  }

  await interaction.deferReply();
  return interaction.editReply({ embeds: await Promise.all(players.map(cardEmbed)) });
}
