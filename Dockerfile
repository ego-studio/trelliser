# syntax=docker/dockerfile:1.7

FROM node:22-slim AS builder
WORKDIR /app

# Install pnpm matching workspace packageManager
RUN corepack enable && corepack prepare pnpm@12.30.1 --activate

# Copy workspace manifests first for layer caching
COPY package.json pnpm-workspace.yaml pnpm-lock.yaml tsconfig.base.json vite.config.ts ./
COPY packages/shared/package.json packages/shared/tsconfig.json packages/shared/tsconfig.build.json ./packages/shared/
COPY apps/api/package.json apps/api/tsconfig.json apps/api/tsconfig.build.json apps/api/drizzle.config.ts ./apps/api/
COPY apps/web/package.json apps/web/tsconfig.json apps/web/vite.config.ts ./apps/web/

RUN pnpm install --frozen-lockfile --config.strictDepBuilds=false

# Copy source code and migrations
COPY packages/shared/src ./packages/shared/src
COPY apps/api/src ./apps/api/src
COPY apps/api/drizzle ./apps/api/drizzle
COPY apps/web/index.html ./apps/web/
COPY apps/web/public ./apps/web/public
COPY apps/web/src ./apps/web/src

# Build shared package, API, and React SPA (Vite+)
RUN pnpm --filter @trelliser/shared build \
 && pnpm --filter @trelliser/api build \
 && pnpm --filter @trelliser/web build

# Prune dev dependencies for a lean runtime image
RUN pnpm prune --prod --config.strictDepBuilds=false

FROM node:22-slim AS runtime
WORKDIR /app
ENV NODE_ENV=production
ENV PORT=3000

RUN groupadd -r trelliser && useradd -r -g trelliser trelliser

COPY --from=builder --chown=trelliser:trelliser /app/package.json /app/pnpm-workspace.yaml ./
COPY --from=builder --chown=trelliser:trelliser /app/node_modules ./node_modules
COPY --from=builder --chown=trelliser:trelliser /app/packages/shared/package.json ./packages/shared/package.json
COPY --from=builder --chown=trelliser:trelliser /app/packages/shared/dist ./packages/shared/dist
COPY --from=builder --chown=trelliser:trelliser /app/apps/api/package.json ./apps/api/package.json
COPY --from=builder --chown=trelliser:trelliser /app/apps/api/node_modules ./apps/api/node_modules
COPY --from=builder --chown=trelliser:trelliser /app/apps/api/dist ./apps/api/dist
COPY --from=builder --chown=trelliser:trelliser /app/apps/api/drizzle ./apps/api/drizzle
COPY --from=builder --chown=trelliser:trelliser /app/apps/web/dist ./apps/web/dist

USER trelliser
EXPOSE 3000

HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:3000/healthz').then(r => process.exit(r.ok ? 0 : 1)).catch(() => process.exit(1))"

CMD ["node", "apps/api/dist/index.js"]
