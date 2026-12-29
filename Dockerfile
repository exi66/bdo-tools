FROM node:24-alpine AS base
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/bot/package.json packages/bot/
COPY packages/server/package.json packages/server/
COPY packages/shared/package.json packages/shared/
COPY packages/web/package.json packages/web/
# pnpm version comes from "packageManager" in package.json
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1].split('+')[0]")"

FROM base AS build
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build:web

FROM base
ENV NODE_ENV=production
# Times shown to users (bot status, logs) are Moscow time
ENV TZ=Europe/Moscow
# Only what the bot and the server need at runtime
RUN pnpm install --frozen-lockfile --prod --filter "@shiel/bot..." --filter "@shiel/server..."
COPY packages/bot/src packages/bot/src
COPY packages/server/src packages/server/src
COPY packages/server/fixtures packages/server/fixtures
COPY packages/shared/src packages/shared/src
COPY --from=build /app/packages/web/dist packages/web/dist
EXPOSE 3000
# Bot and server side by side in one container; the database is in /app/data (mounted)
CMD ["pnpm", "start"]
