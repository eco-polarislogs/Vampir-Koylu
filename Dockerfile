# Oyun sunucusu imajı (Fly.io / Railway / herhangi bir Docker ortamı).
# Derleme: depo kökünde `docker build -t gece-yarisi-server .`
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

# Önce yalnızca manifestler: bağımlılık katmanı kod değişince yeniden kurulmaz.
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/shared/package.json packages/shared/
COPY packages/game-engine/package.json packages/game-engine/
COPY apps/server/package.json apps/server/
RUN pnpm install --frozen-lockfile --prod --filter "@gece-yarisi/server..."

COPY tsconfig.base.json ./
COPY packages/shared packages/shared
COPY packages/game-engine packages/game-engine
COPY apps/server apps/server

ENV NODE_ENV=production PORT=3001
EXPOSE 3001
USER node
# tsx: paylaşılan paketler TypeScript kaynağı olarak tüketilir (derleme adımı yok).
CMD ["node", "node_modules/tsx/dist/cli.mjs", "apps/server/src/index.ts"]
