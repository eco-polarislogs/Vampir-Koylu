# Oyun sunucusu + web sürümü (Render / Fly.io / herhangi bir Docker ortamı).
# Derleme: depo kökünde `docker build -t gece-yarisi-server .`
# Web sürümü de burada derlenir: GitHub'a push yetmesi için önceden paket hazırlamak gerekmez.
FROM node:24-slim AS base
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH
RUN corepack enable
WORKDIR /app

FROM base AS web
ENV CI=1 EXPO_NO_TELEMETRY=1
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml tsconfig.base.json ./
COPY packages/shared/package.json packages/shared/
COPY packages/game-engine/package.json packages/game-engine/
COPY apps/mobile/package.json apps/mobile/
RUN pnpm install --frozen-lockfile --filter "@gece-yarisi/mobile..."
COPY packages packages
COPY apps/mobile apps/mobile
# Adres boş: tarayıcı sürümü sunucuyu kendi adresinde bulur.
# İşçi sayısı sınırlı: Metro yoksa makinedeki her çekirdeğe bir işçi açar ve Render'ın 8 GB'lık
# derleme belleğini aşar ("Ran out of memory").
RUN cd apps/mobile && EXPO_PUBLIC_SERVER_URL= npx expo export -p web --max-workers 2 --output-dir /web

FROM base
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
# Yerel klasörde APK varsa (scripts/release.sh) o da kalır.
COPY --from=web /web apps/server/web
COPY apps/server/public/indir.html apps/server/web/indir.html

ENV NODE_ENV=production PORT=3001
EXPOSE 3001
USER node
# tsx: paylaşılan paketler TypeScript kaynağı olarak tüketilir (derleme adımı yok).
CMD ["node", "node_modules/tsx/dist/cli.mjs", "apps/server/src/index.ts"]
