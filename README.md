# bdo-tools

Self-hosted tools for Black Desert Online, one site over one database:

- **Arena of Solare** — statistics: the collector reads the game's rank list, fetches match details, downloads
  replays, parses them into Postgres and serves them read-only through PostgREST;
- **Sieges** — who holds nodes and castles, and a siege map with shared drawings;
- **Umaru** — a Discord bot that reports rare auction registrations and new coupons, and shows a player of the
  Arena with `/solare` (by a mention, by the family name, or oneself).

Not affiliated with Pearl Abyss. It relies on internal APIs that may change or disappear.

The game API and the replay format are described in [docs/SPEC.md](docs/SPEC.md) (Russian), with a
standalone Python parser in [docs/solare_ref.py](docs/solare_ref.py).

## Run

1. `cp .env.example .env` and set the two passwords and `BETTER_AUTH_SECRET`.
2. Start:

```sh
docker compose up -d --build
docker compose logs -f
```

The site is at `http://127.0.0.1:5173`, the API at `http://127.0.0.1:3000`. `docker compose down` stops everything
and keeps the data. The containers are those of production (see Deploy) and a `postgres` of their own.

## Sign-in and player links

The sign-in service ([Better Auth](https://better-auth.com) on [Hono](https://hono.dev)) listens on port 3001.
Create an application at <https://discord.com/developers/applications>, add the redirect
`<AUTH_URL>/api/auth/callback/discord` and put its id and secret into `.env`. Without them the service
runs, but nobody can sign in.

| Variable                                     | Meaning                                                      |
| -------------------------------------------- | ------------------------------------------------------------ |
| `BETTER_AUTH_SECRET`                         | 32 random characters or more                                 |
| `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | the Discord application                                      |
| `ADMIN_DISCORD_IDS`                          | Discord user ids of those who confirm links, comma separated |
| `AUTH_URL`                                   | address of this service as browsers see it                   |
| `FRONT_URL`                                  | address of the site, the only one allowed to call it         |
| `COOKIE_DOMAIN`                              | parent domain of the site and this service; empty locally    |

The session is a cookie: keep the site and this service on subdomains of one domain, and send requests
with `credentials: 'include'`. Signing in starts with `POST /api/auth/sign-in/social` with
`{"provider": "discord", "callbackURL": "<FRONT_URL>"}`, which answers with the `url` to open.

| Request                                         | Who   | Does                                             |
| ----------------------------------------------- | ----- | ------------------------------------------------ |
| `GET /api/me`                                   | user  | the user, whether they are an admin, their links |
| `PUT /api/me/links/:region` `{"userNo": "..."}` | user  | claims a player, one per region                  |
| `DELETE /api/me/links/:region`                  | user  | removes the claim                                |
| `GET /api/admin/links` (`?verified=true`)       | admin | claims to confirm, or confirmed links            |
| `POST /api/admin/links/:userId/:region/verify`  | admin | confirms a claim                                 |
| `DELETE /api/admin/links/:userId/:region`       | admin | rejects a claim or withdraws a link              |
| `GET`, `POST /api/admin/seasons`                 | admin | lists seasons, adds one                           |
| `PUT`, `DELETE /api/admin/seasons/:id`           | admin | changes or removes a season                       |

Discord only proves who the Discord user is, so a claim counts once an admin has confirmed it.
Find a player's `userNo` through `/leaderboard?region=eq.EU&current=is.true&nickname=eq.<family name>` of the API.

## Site

Pages are rendered on the server: the ladder at `/solare/<region>`, classes, a page per player and per match
(`/solare/match/<id>`, with previews for links sent to Discord and others), the profile with player links, the
admin page, the siege map and Umaru. Russian and English. Class and stance names live in
[apps/web/src/messages](apps/web/src/messages).

A match with a replay parsed (see Replay player) is played back in 3D: the players on the arena with their HP,
mana, stamina and skills, a timeline of each round, full screen, a camera that follows the fight and the keys of a
video player. Its replay file can be downloaded while it is kept.

| Variable    | Meaning                                 |
| ----------- | --------------------------------------- |
| `API_URL`   | the statistics API as browsers reach it |
| `AUTH_URL`  | the sign-in service as browsers see it  |
| `FRONT_URL` | the site itself                         |
| `REGIONS`   | regions to offer                        |

## Deploy

The database runs on its own, apart from this repository. GitHub builds two images, `web` (the site) and `api`
(everything else), and [Dokploy](https://dokploy.com) runs them as a Compose service with a container for each
service ([deploy/compose.yml](deploy/compose.yml)). A `v*` tag runs the checks, pushes
`ghcr.io/<owner>/<repo>-web` and `-api` and asks Dokploy to deploy
([release.yml](.github/workflows/release.yml)).

| Service            | What it is                                                          |
| ------------------ | ------------------------------------------------------------------- |
| `web`              | the site, port 5173                                                 |
| `postgrest`        | the read-only statistics API, port 3000                             |
| `auth`             | sign-in, admin page, siege maps, the bot's settings, port 3001      |
| `migrate`          | brings the database up to date and exits; the others start after it |
| `rotation`         | removes what has been kept long enough, see below                   |
| `collector-solare` | the Arena's collector, profile `solare`                             |
| `collector-sieges` | holders of nodes and castles, profile `sieges`                      |
| `collector-umaru`  | the auction queue and the coupons, profile `umaru`                  |
| `bot`              | the Discord bot, profile `bot`                                      |

Once:

1. In Dokploy, create a Postgres service (`postgres:18`). Give it its own instance: the migrations create
   cluster-wide roles. Set up its backups.
2. Create a Compose service with the Git provider: this repository, branch `main`, compose path
   `./deploy/compose.yml`, auto deploy off. Make the two packages public on GitHub, or give Dokploy credentials
   for the registry.
3. Set its environment:

   | Variable                                     | Value                                                  |
   | -------------------------------------------- | ------------------------------------------------------ |
   | `COMPOSE_PROFILES`                           | `solare,sieges,umaru,bot`                              |
   | `DB_ADDRESS`                                 | `<internal host of the Postgres service>:5432/<name>`  |
   | `DB_USER`, `DB_PASSWORD`                     | its user and password (letters and digits)             |
   | `AUTHENTICATOR_PASSWORD`                     | a new password for the role PostgREST logs in with     |
   | `BETTER_AUTH_SECRET`                         | 32 random characters or more                           |
   | `API_URL`, `AUTH_URL`                        | `https://<api domain>`                                 |
   | `FRONT_URL`                                  | `https://<site domain>`                                |
   | `COOKIE_DOMAIN`                              | the parent domain of both                              |
   | `DISCORD_CLIENT_ID`, `DISCORD_CLIENT_SECRET` | the Discord application                                |
   | `ADMIN_DISCORD_IDS`                          | who has every permission                               |
   | `DISCORD_TOKEN`                              | the bot's token                                        |
   | `ALERT_WEBHOOK_URL`                          | Discord webhook for errors and alerts                  |

4. Add the domains: the site one to `web`, port 5173; the API one twice, path `/` to `postgrest`, port 3000,
   and path `/api` to `auth`, port 3001 (do not strip the path). Keep both under one parent domain and set it
   as `COOKIE_DOMAIN`, or `/admin` is not found for anyone.
5. In the GitHub repository, add the secrets `DOKPLOY_URL`, `DOKPLOY_API_KEY` and `DOKPLOY_COMPOSE_ID`.

The statistics API is public and read-only.

## Cookie

The rank list and replays need no cookie. Match details are only answered when the request has the
`blackdesert<locale>` cookie. It is not a login: any value is accepted.

A value is already set in [apps/api/src/collector/cookies.ts](apps/api/src/collector/cookies.ts). The collector picks the
name by region (`blackdeserten-us` for EU and NA, `blackdesertru-ru` for RU). For other regions add their
locale to `LOCALES`.

## Settings

In `.env` locally, in the environment of the Compose service in Dokploy.

| Variable                | Default             | Meaning                                                                            |
| ----------------------- | ------------------- | ---------------------------------------------------------------------------------- |
| `REGIONS`               | `RU,EU`             | `RU`, `EU`, `NA`, `KR`, `JP`, `TW`, `SA`, `ASIA`, `TR`; only RU and EU are checked |
| `RANK_INTERVAL_MINUTES` | `1`                 | how often the rank list is read; new matches come only from it                     |
| `REQUEST_DELAY_MS`      | `5000`              | pause between game server requests of one region, at least 1000                    |
| `DETAIL_BATCH`          | `20`                | most matches in one details request                                                |
| `MATCH_LIMIT`           | `0`                 | queue only the newest N matches of a rank list; `0` queues all, see below          |
| `REPLAY_KEEP_DAYS`      | `1`                 | how long `.repz` files (3-6 MB each) are kept, see below                           |
| `REPLAY_KEEP_GB`        | `5`                 | and how much of them; the oldest go first                                          |
| `TRACK_TOP`             | `100`               | replay player for matches with someone of this top of the rank list; `0` is off    |
| `TRACK_KEEP_MONTHS`     | `6`                 | how long movement and skills are kept                                              |
| `REPLAY_HOLD_GB`        | `5`                 | room for replays the parser cannot be trusted with, see below                      |
| `REPLAY_WORKERS`        | `1`                 | processes parsing movement and skills                                              |
| `COMPOSE_PROFILES`      |                     | which of `solare`, `sieges`, `umaru` (collectors) and `bot` run                    |
| `API_BIND`, `API_PORT`  | `127.0.0.1`, `3000` | where the API listens; `0.0.0.0` exposes it                                        |

The first start queues about 2000 matches per region, at 3-6 MB each. With `MATCH_LIMIT=500` it
takes a quarter of that. The CDN deletes old replays, so what is skipped may be gone later.

Each region is collected independently and every table is keyed by region.

Replay files are written to `<region>/<record number>.repz` in the Docker volume `replays`
(`/data/replays` inside `collector-solare`), or to `apps/api/data/replays` without Docker, and removed after
`REPLAY_KEEP_DAYS` or beyond `REPLAY_KEEP_GB`. The removing is done by `rotation` (`pnpm --filter api rotation`
without Docker), which also drops tracks older than `TRACK_KEEP_MONTHS`. While a file is there the match page offers it for download,
and a signed-in user may keep up to 5 of them, which are not removed: `rotation` takes those to
`favorites/`, a volume of its own (`favorites`), within a minute. Back that volume up in Dokploy to keep them. Copy them out with
`docker compose cp collector-solare:/data/replays ./replays`.

## Replay player

Where everyone was, their HP, mana, stamina and skills are read from the player files of a replay by
`replay-worker` (profile `solare`, `pnpm --filter api replay-worker` without Docker), apart from the collector.
Matches parsed before are queued with `docker compose exec replay-worker node src/replay-worker/backfill.ts`; with `--again` the matches that have a player already are read once more from
their saved files.

The site plays a match back over a 3D model of the arena, `<x>_<z>.glb` of its centre, made from the game client
by bdo-area-extractor. Without a model the players are shown over a grid.

The models are not kept in git: they are a Docker image of their own, `ghcr.io/exi66/bdo-arenas`, which the site's
image copies them from (the version is in the [Dockerfile](Dockerfile)). For development `pnpm arenas:pull` puts
them into `apps/web/public/arena/3d/`. New ones are published with `pnpm arenas:publish <version> [folder]`, which
needs `docker login ghcr.io` with a token that may write packages. To serve them from elsewhere (with CORS), build
the site with `NEXT_PUBLIC_ARENA_URL`.

## A new replay format

A replay of an unknown game version, or one that fails to parse or does not look like a match, is kept in
`<REPLAY_DIR>/hold` up to `REPLAY_HOLD_GB`; what is held is never pushed out.
The webhook is told once. While the version is unknown the oldest matches are taken first, as the
CDN deletes them first. After the parser is fixed, `reparse` reads the held files.

## Failures and bot protection

A replay that cannot be downloaded, parsed or saved is tried three more times, 30 minutes apart, and
then left as `failed`.

After a failed rank list or details request, including a challenge page from the game site's bot
protection, the collector pauses that step for the region: 5 minutes, doubling up to 20. It does not
try to get around the protection.

With `ALERT_WEBHOOK_URL` set, every service sends its errors to that Discord webhook, the same one at most once
an hour, and so the alerts about replays. Without it they are only in the logs.

History starts when you start collecting: the CDN deletes old replays.

## Seasons

Season dates and types are not in the collected data, so an admin enters them on the site's `/admin` page.
Periods of one region must not overlap. A season is derived from the match date, so adding one also labels
old matches.

A new season type is one row: `insert into private.season_type (code) values ('own_gear')`.

The API returns class and stance codes (`class_id`, `skill_branch`); clients name them, see the tables in [docs/SPEC.md](docs/SPEC.md).

## API

| Path                                          | Content                                                                                                                                   |
| --------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- |
| `/leaderboard`                                | official rank list, one row per player: the live one (`current=is.true`) and each finished season's last (`season=eq.…&current=is.false`) |
| `/standings`                                  | how place and win/loss record changed over time                                                                                           |
| `/player_classes`                             | which classes the list named for a player, and when                                                                                       |
| `/seasons`                                    | seasons you have entered, with their type                                                                                                 |
| `/matches`                                    | matches with score, date and season                                                                                                       |
| `/match_players`                              | final per-player stats, rating, character, guild                                                                                          |
| `/rating_changes`                             | rating gained or lost by each player of a match                                                                                           |
| `/rounds`, `/kills`                           | round timing and kill log                                                                                                                 |
| `/players`, `/class_stats`, `/rating_history` | aggregates                                                                                                                                |
| `/status`                                     | how far collection has got                                                                                                                |

Queries use [PostgREST syntax](https://docs.postgrest.org/en/stable/references/api/tables_views.html):

```
/match_players?region=eq.EU&nickname=eq.<family name>&order=played_at.desc&limit=20
/class_stats?region=eq.EU&order=picks.desc
```

## What the numbers mean

- **Sample.** Only matches of players on the rank list are collected, so statistics describe the top of the ladder.
- **Players** are identified by `user_no`, the game's account id; `nickname` is the latest one seen.
- **Only parsed replays appear** in match and player views. API answers are kept, but they name players without ids.
- **`played_at`** is when the replay was uploaded to the CDN.
- **`rating`** is the value stored in the replay, taken before the match.
- **`rating_change`** is known only for the player whose match list was requested.
- **Final totals are authoritative.** Statistics come from them; the kill log is a supplement.

## Development

Node 24 or newer, pnpm and Docker. The API runs without a build step.

| Path                 | Content                                                           |
| -------------------- | ----------------------------------------------------------------- |
| [apps/api](apps/api) | collector, replay parser, migrations, sign-in service; plain Node |
| [apps/web](apps/web) | the site: Next.js                                                 |
| [deploy](deploy)     | what runs in production, and what a local run adds                |
| [docs](docs)         | game API and replay format                                        |

To work on the site, run the rest in Docker without collecting, and the dev server beside it. `WEB_PORT`
moves the container's own copy of the site out of the way:

```sh
pnpm install
COMPOSE_PROFILES= WEB_PORT=8080 docker compose up -d --build
pnpm dev:web        # http://localhost:5173
```

```sh
pnpm test           # the API's tests start a throwaway Postgres in Docker
                    # parser tests also need real replays in .local/replays/<region>/<id>/, else they are skipped
pnpm lint && pnpm format:check && pnpm typecheck && pnpm build   # with the tests, what CI runs
node apps/api/src/parser/cli.ts match.repz
```

After a parser change, re-read the saved replays:

```sh
docker compose exec collector-solare node src/collector/reparse.ts
```

## License

[MIT](LICENSE). The class symbols, portraits and models of the arenas (`apps/web/public`: `classes`, `portraits`,
`arena`; the image `bdo-arenas`; and `src/components/class-icons.ts` made from the first) are the game's own art. So is the Arena's icon
(`solare-icon.ts`, the favicons), traced from it. All of these belong to Pearl Abyss and are not covered by the license.
