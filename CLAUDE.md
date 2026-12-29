# shiel-bot — notes for the agent

Discord bot that watches the Black Desert Online market registration queue and coupons, plus a small web page where a
user sets their notifications. Brought onto the `github.com/exi66/starter` conventions. Unlike the other starter
projects it is a pnpm monorepo with a server, so there is no GitHub Pages deploy. UI text and docs are in Russian.

```
packages/shared/   config from the root .env, better-sqlite3 database and migrations (JS)
packages/bot/      Discord bot on @sapphire/framework (JS)
packages/server/   Express API; also serves the built web (JS)
packages/web/      settings page: Vite, React, TypeScript, Tailwind 4, shadcn (the part that follows the starter UI)
```

## Commands

```
pnpm dev:server | dev:web | dev:bot | build | start | test | typecheck | lint | format | format:check | mint-link
```

Check every change with `pnpm audit && pnpm lint && pnpm format:check && pnpm typecheck && pnpm test && pnpm build`
(what CI runs). `pnpm dev` and `pnpm start` also start the bot, which connects to Discord with the token from `.env`:
to look at the web only, run `dev:server` and `dev:web`. `pnpm mint-link` makes a settings link for local testing
(it writes to the database from `DATABASE_PATH`).

## Deploy

- A `v*` tag runs `.github/workflows/release.yml`: checks (`ci.yml`), build of the `Dockerfile`, push to
  `ghcr.io/exi66/shiel-bot`, then Dokploy pulls the image and deploys it. Nothing is built on the server, and a push to
  `main` does not deploy.
- One container runs the bot and the server (`pnpm start`); the server serves `packages/web/dist` and the API. The
  `build:web` and `start` scripts are used by the `Dockerfile`, keep their names.
- Secrets and settings are environment variables in Dokploy; locally the root `.env` (see `.env.example`). The
  database lives in `data/` (mounted to `/app/data`): never commit or delete it.
- The release needs the `DOKPLOY_URL`, `DOKPLOY_API_KEY` and `DOKPLOY_APP_ID` repository secrets.
- Commit, tag and push only when asked.

## Rules

- **shadcn components are generated, never hand-written or edited.** Add them in `packages/web` with
  `pnpm dlx shadcn@latest add <name>` (preset `b1oVxvbE`, style `base-sera`, Base UI primitives: no `asChild`, use the
  `render` prop). Own components live in `packages/web/src/components/`.
- **Theme comes from the starter** (`@exi/theme`). Never edit the theme part of `packages/web/src/index.css`
  (everything above the "shiel-bot: project styles" comment); change it in the starter and reinstall with
  `pnpm dlx shadcn@latest add @exi/theme --overwrite`. The theme is the full palette (colours, radius, focus ring,
  font) and needs no preset applied first; the preset only sets component style. The file is not formatted by prettier
  on purpose.
- i18n: web strings go through `t()` / `i18next.t()`, keys are typed from `src/messages/ru.json`; only Russian
  (`en.json` is an empty placeholder). `src/lib/i18n.ts` is the starter's file, kept identical. Bot messages and item
  names are not translated.
- Web HTTP goes through `ky` with zod schemas in `src/lib/api.ts`.
- Web `base` stays `/` (the settings page is at `/user/<token>`; relative asset paths would break there).
- `pnpm-workspace.yaml` overrides: `undici` must stay on 6.x (`@discordjs/rest` breaks on 7+). Remove an override once
  `pnpm audit` is clean without it. After `pnpm add`, check that file for silently added `minimumReleaseAgeExclude`.
- Dependency updates: Renovate (`renovate.json` extends `github>exi66/starter`).
