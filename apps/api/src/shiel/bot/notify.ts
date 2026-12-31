import type { Client, MessageCreateOptions, User } from 'discord.js';

/** A direct message to each. Closed messages and deleted accounts are passed over. */
export async function sendDirect(
  client: Client,
  userIds: string[],
  message: (user: User) => MessageCreateOptions,
): Promise<number> {
  let sent = 0;
  for (const id of userIds) {
    try {
      const user = await client.users.fetch(id);
      await user.send(message(user));
      sent++;
    } catch {
      // One user must not stop the rest.
    }
  }
  return sent;
}
