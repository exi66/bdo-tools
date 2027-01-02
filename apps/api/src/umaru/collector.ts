// The collector of umaru: every minute the coupons and the registration queue are read and published. The
// site shows them, and the bot, where it runs, tells subscribers what is new.
import { constants } from 'node:crypto';
import { Agent, request } from 'node:https';
import pg from 'pg';
import { parseCoupons, parseWaitList } from './market.ts';
import { publish } from './store.ts';
import { report, reportCrashes } from '../report.ts';

const TIMEOUT_MS = 15_000;
const INTERVAL_MS = 60_000;

reportCrashes('collector-umaru');

/** Without the address or the cookie the queue is not watched. */
const marketUrl = process.env.MARKET_URL ?? '';
const marketCookie = process.env.MARKET_COOKIE ?? '';
/** Without it coupons are not watched. */
const couponsUrl = process.env.COUPONS_URL ?? '';

const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 2 });

/** The market still uses the legacy TLS handshake. */
const legacyTls = new Agent({ secureOptions: constants.SSL_OP_LEGACY_SERVER_CONNECT });

function postMarket(path: string): Promise<string> {
  return new Promise((resolve, reject) => {
    const call = request(
      new URL(path, marketUrl),
      {
        method: 'POST',
        agent: legacyTls,
        signal: AbortSignal.timeout(TIMEOUT_MS),
        headers: {
          accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'content-type': 'application/json',
          'content-length': '2',
          cookie: marketCookie,
          referer: marketUrl,
          'user-agent':
            'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
        },
      },
      (response) => {
        let body = '';
        response.setEncoding('utf8');
        response.on('data', (chunk) => (body += chunk));
        response.on('end', () => resolve(body));
        response.on('error', reject);
      },
    );
    call.on('error', reject);
    call.end('{}');
  });
}

async function collectCoupons(): Promise<void> {
  const response = await fetch(couponsUrl, {
    headers: { 'user-agent': 'Umaru' },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (!response.ok) throw new Error(`HTTP ${response.status}`);
  await publish(pool, 'coupons', parseCoupons(await response.text()));
}

async function collectQueue(): Promise<void> {
  const text = await postMarket('Home/GetWorldMarketWaitList');
  let body: unknown;
  try {
    body = JSON.parse(text);
  } catch {
    // During maintenance the market answers with a page.
    console.warn('umaru: the market is unavailable');
    return;
  }
  await publish(pool, 'queue', parseWaitList(body));
}

/** Skips a round while the previous one still runs. */
function exclusive(name: string, run: () => Promise<void>) {
  let running = false;
  return async () => {
    if (running) return;
    running = true;
    try {
      await run();
    } catch (error) {
      await report(`umaru ${name}`, error);
    } finally {
      running = false;
    }
  };
}

const coupons = exclusive('coupons', collectCoupons);
const queue = exclusive('queue', collectQueue);
const round = () => {
  if (couponsUrl) void coupons();
  if (marketUrl && marketCookie) void queue();
};

round();
const timer = setInterval(round, INTERVAL_MS);
for (const signal of ['SIGINT', 'SIGTERM'] as const) {
  process.once(signal, () => {
    clearInterval(timer);
    void pool.end().then(() => process.exit(0));
  });
}
