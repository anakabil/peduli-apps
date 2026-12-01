# PEDULI Apps untuk server sendiri (VPS dengan Coolify atau Docker Compose)
# Build: tanpa akses basis data. Saat kontainer mulai: migrasi skema, lalu server Next.js.

FROM node:22-bookworm-slim AS base
RUN apt-get update && apt-get install -y --no-install-recommends openssl ca-certificates curl && rm -rf /var/lib/apt/lists/*
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1

FROM base AS deps
COPY package.json package-lock.json ./
COPY prisma ./prisma
RUN npm ci

FROM deps AS build
COPY . .
# URL basis data palsu hanya untuk build (Prisma tidak tersambung saat build); tidak tersimpan di image
# Kunci Google Maps (opsional) dibaca saat build karena dipakai di peramban
ARG NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=""
ARG NEXT_PUBLIC_GOOGLE_CLIENT_ID=""
ENV NEXT_OUTPUT=standalone \
    NEXT_PUBLIC_GOOGLE_MAPS_API_KEY=$NEXT_PUBLIC_GOOGLE_MAPS_API_KEY \
    NEXT_PUBLIC_GOOGLE_CLIENT_ID=$NEXT_PUBLIC_GOOGLE_CLIENT_ID
RUN DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build" npx prisma generate && DATABASE_URL="postgresql://build:build@127.0.0.1:5432/build" npx next build

FROM base AS prisma-cli
RUN mkdir -p /opt/prisma-cli && cd /opt/prisma-cli && npm init -y >/dev/null && npm install --omit=dev --no-audit --no-fund prisma@6.19.3

FROM base AS run
ENV NODE_ENV=production PORT=3000 HOSTNAME=0.0.0.0
RUN groupadd -r peduli && useradd -r -g peduli -d /app peduli
COPY --from=build --chown=peduli:peduli /app/.next/standalone ./
COPY --from=build --chown=peduli:peduli /app/.next/static ./.next/static
COPY --from=build --chown=peduli:peduli /app/public ./public
COPY --from=build --chown=peduli:peduli /app/prisma ./prisma
COPY --from=build --chown=peduli:peduli /app/scripts/migrate.mjs ./scripts/migrate.mjs
COPY --from=build --chown=peduli:peduli /app/scripts/create-admin.mjs ./scripts/create-admin.mjs
# CLI Prisma lengkap di folder terpisah untuk `migrate deploy` saat start
COPY --from=prisma-cli /opt/prisma-cli /opt/prisma-cli
ENV PRISMA_CLI=/opt/prisma-cli/node_modules/prisma/build/index.js
USER peduli
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl -fsS "http://127.0.0.1:${PORT:-3000}/api/health" >/dev/null || exit 1
CMD ["sh", "-c", "node scripts/migrate.mjs && exec node server.js"]
