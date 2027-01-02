# Two images: `web` is the site; `api` is everything else of this repository, and each of its services is
# a container of its own with its own command (deploy/compose.yml).

# The 3D models of the arenas, not kept in git: `pnpm arenas:publish` puts them there and changes this line.
ARG ARENAS=ghcr.io/exi66/bdo-arenas:1
FROM ${ARENAS} AS arenas

FROM node:24-alpine AS pnpm
# pnpm version comes from "packageManager" in package.json
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1].split('+')[0]")"

FROM pnpm AS web-build
ENV NEXT_TELEMETRY_DISABLED=1
# Where the site takes the arenas' 3D models from, if not from its own /solare/3d.
ARG NEXT_PUBLIC_ARENA_URL
ENV NEXT_PUBLIC_ARENA_URL=$NEXT_PUBLIC_ARENA_URL
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web
COPY apps/web apps/web
RUN pnpm --filter web build

FROM pnpm AS api-modules
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --prod --filter api

FROM node:24-alpine AS api
WORKDIR /app
COPY --from=api-modules /app ./
COPY apps/api/src apps/api/src
COPY apps/api/db apps/api/db
# One-off jobs, such as importing what Umaru had.
COPY apps/api/scripts apps/api/scripts
# Where the Arena's collector keeps replays.
RUN mkdir -p /data/replays/favorites && chown -R node /data
ENV NODE_ENV=production
USER node
WORKDIR /app/apps/api
CMD ["node", "src/auth/main.ts"]

FROM node:24-alpine AS web
WORKDIR /app
COPY --from=web-build /app/apps/web/.next/standalone ./
COPY --from=web-build /app/apps/web/.next/static apps/web/.next/static
COPY --from=web-build /app/apps/web/public apps/web/public
COPY --from=arenas / apps/web/public/solare/3d
# The server writes its cache here (optimized images among it).
RUN mkdir -p apps/web/.next/cache && chown node apps/web/.next/cache
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=5173 HOSTNAME=0.0.0.0
USER node
EXPOSE 5173
CMD ["node", "apps/web/server.js"]
