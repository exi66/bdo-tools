# Everything but the database in one image: the site, PostgREST, the sign-in service and the collector.
FROM node:24-alpine AS pnpm
# pnpm version comes from "packageManager" in package.json
WORKDIR /app
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN npm install -g "pnpm@$(node -p "require('./package.json').packageManager.split('@')[1].split('+')[0]")"

FROM pnpm AS web
ENV NEXT_TELEMETRY_DISABLED=1
COPY apps/web/package.json apps/web/
RUN pnpm install --frozen-lockfile --filter web
COPY apps/web apps/web
RUN pnpm --filter web build

FROM pnpm AS api
COPY apps/api/package.json apps/api/
RUN pnpm install --frozen-lockfile --prod --filter api

# A static binary, so it runs on any base.
FROM postgrest/postgrest:v12.0.2 AS postgrest

FROM node:24-alpine
COPY --from=postgrest /bin/postgrest /usr/local/bin/postgrest
WORKDIR /app
COPY --from=api /app ./
COPY apps/api/src apps/api/src
COPY apps/api/db apps/api/db
COPY docker/start.ts docker/
COPY --from=web /app/apps/web/.next/standalone /web
COPY --from=web /app/apps/web/.next/static /web/apps/web/.next/static
COPY --from=web /app/apps/web/public /web/apps/web/public
RUN mkdir /data && chown node /data
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1
USER node
# PostgREST, the sign-in service, the site.
EXPOSE 3000 3001 5173
HEALTHCHECK --start-period=60s CMD wget -qO /dev/null http://127.0.0.1:3000/seasons && wget -qO /dev/null http://127.0.0.1:3001/health && wget -qO /dev/null http://127.0.0.1:5173/favicon.ico
WORKDIR /app/apps/api
CMD ["node", "/app/docker/start.ts"]
