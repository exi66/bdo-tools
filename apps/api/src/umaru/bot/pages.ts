// A reply in pages, turned with buttons by the one who asked.
import { report } from '../../report.ts';
import {
  ActionRowBuilder,
  ButtonBuilder,
  ButtonStyle,
  MessageFlags,
  type ChatInputCommandInteraction,
  type EmbedBuilder,
} from 'discord.js';

const IDLE_MS = 5 * 60_000;

export async function replyPaged(interaction: ChatInputCommandInteraction, pages: EmbedBuilder[]): Promise<void> {
  let page = 0;
  const view = () => {
    const button = (id: string, label: string, off: boolean) =>
      new ButtonBuilder().setCustomId(id).setLabel(label).setStyle(ButtonStyle.Secondary).setDisabled(off);
    const last = pages.length - 1;
    const buttons = new ActionRowBuilder<ButtonBuilder>().addComponents(
      button('first', '⏮', page === 0),
      button('previous', '◀', page === 0),
      button('page', `${page + 1} / ${pages.length}`, true),
      button('next', '▶', page === last),
      button('last', '⏭', page === last),
    );
    return { embeds: [pages[page]!], components: pages.length > 1 ? [buttons] : [] };
  };
  const reply = await interaction.reply({ ...view(), withResponse: true });
  const message = reply.resource?.message;
  if (!message || pages.length < 2) return;
  const presses = message.createMessageComponentCollector({ idle: IDLE_MS });
  presses.on('collect', (press) => {
    void (async () => {
      if (press.user.id !== interaction.user.id)
        return press.reply({ content: 'Это не ваш список.', flags: MessageFlags.Ephemeral });
      const to = { first: 0, previous: page - 1, next: page + 1, last: pages.length - 1 }[press.customId];
      page = to ?? page;
      return press.update(view());
    })().catch((error: unknown) => report('umaru pages', error));
  });
  presses.on('end', () => void interaction.editReply({ components: [] }).catch(() => null));
}
