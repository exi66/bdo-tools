// Where every process tells what went wrong: to its log, and to a Discord webhook when ALERT_WEBHOOK_URL is set.
// It needs neither the database nor the bot, which may be what has failed. The same error is sent once an hour.

const REPEAT_MS = 60 * 60_000;
const TIMEOUT_MS = 10_000;
/** What Discord takes in one message. */
const LIMIT = 2000;

const seen = new Map<string, { sentAt: number; repeats: number }>();

/** Without the passwords of addresses and the values of the variables that are secrets. */
export function clean(text: string, env: NodeJS.ProcessEnv = process.env): string {
  let result = text.replace(/(\w+:\/\/)[^\s/@]+@/g, '$1***@');
  for (const [name, value] of Object.entries(env))
    if (value && value.length >= 6 && /TOKEN|SECRET|PASSWORD|COOKIE|WEBHOOK/.test(name))
      result = result.replaceAll(value, '***');
  return result;
}

/** Whether the webhook took it. Never throws. */
export async function send(text: string): Promise<boolean> {
  const url = process.env.ALERT_WEBHOOK_URL;
  if (!url) return false;
  try {
    const response = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      // An error's text must not ping anybody.
      body: JSON.stringify({ content: clean(text).slice(0, LIMIT), allowed_mentions: { parse: [] } }),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return true;
  } catch (error) {
    console.warn(`webhook: ${clean((error as Error).message)}`);
    return false;
  }
}

/** `source` is the part that failed; `note` is what is done about it, and does not make the error another one. */
export async function report(source: string, error: unknown, note = ''): Promise<void> {
  const message = error instanceof Error ? error.message : String(error);
  const line = `${source}: ${message}${note && ` (${note})`}`;
  console.error(clean(line));
  // Numbers such as of a match do not make it another error either.
  const key = `${source}: ${message}`.replace(/\d+/g, '#');
  const now = Date.now();
  const last = seen.get(key);
  if (last && now - last.sentAt < REPEAT_MS) {
    last.repeats++;
    return;
  }
  if (seen.size >= 500) seen.clear();
  seen.set(key, { sentAt: now, repeats: 0 });
  const repeats = last?.repeats ? `\nПовторов с прошлого сообщения: ${last.repeats}.` : '';
  await send(`⚠️ ${line}${repeats}`);
}

/** Tells of what kills the process, then lets it die. */
export function reportCrashes(source: string): void {
  process.on('uncaughtException', (error) => {
    console.error(error);
    void report(source, error, 'процесс упал').finally(() => process.exit(1));
  });
}
