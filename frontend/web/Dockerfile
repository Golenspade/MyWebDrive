ARG PNPM_VERSION=9.7.0
FROM node:24.18.1-bookworm-slim AS builder
ARG PNPM_VERSION
WORKDIR /workspace
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
COPY packages/common/package.json ./packages/common/package.json
COPY packages/observability/package.json ./packages/observability/package.json
COPY services/core-api/package.json ./services/core-api/package.json
COPY services/email-provider/package.json ./services/email-provider/package.json
COPY services/storage/package.json ./services/storage/package.json
COPY frontend/web/package.json ./frontend/web/package.json
RUN corepack enable && corepack prepare pnpm@${PNPM_VERSION} --activate
RUN pnpm install --frozen-lockfile --filter @mywebdrive/web
COPY frontend/web ./frontend/web
RUN pnpm --filter @mywebdrive/web build

FROM node:24.18.1-bookworm-slim AS runner
ENV NODE_ENV=production
ENV PORT=4323
ENV HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=builder --chown=node:node /workspace/frontend/web/dist ./dist
COPY --from=builder --chown=node:node /workspace/frontend/web/server.mjs ./server.mjs
USER node
EXPOSE 4323
CMD ["node", "server.mjs"]
