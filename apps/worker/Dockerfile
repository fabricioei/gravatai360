# syntax=docker/dockerfile:1.7
# Worker permanente (BullMQ) e tarefa de migração do banco. Construir a partir da raiz:
#   docker build -f apps/worker/Dockerfile -t gravatai360-worker .
FROM node:22-bookworm-slim AS base
# COREPACK_HOME fixo e legível: o usuário "app" (sem home) usa o pnpm já baixado, sem acessar a rede.
ENV PNPM_HOME=/pnpm PATH=/pnpm:$PATH COREPACK_HOME=/corepack COREPACK_ENABLE_DOWNLOAD_PROMPT=0
RUN corepack enable && corepack prepare pnpm@10.28.0 --activate && chmod -R a+rX /corepack
WORKDIR /repo

FROM base AS build
COPY . .
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile --filter "@g360/worker..." --filter "@g360/database..." \
  && DATABASE_URL=postgresql://build:build@localhost:5432/build pnpm --filter @g360/database db:generate

FROM base AS runtime
ENV NODE_ENV=production
RUN groupadd --system --gid 1001 app && useradd --system --uid 1001 --gid app app
COPY --from=build --chown=app:app /repo /repo
USER app
EXPOSE 8081
HEALTHCHECK --interval=30s --timeout=5s --start-period=30s --retries=3 \
  CMD node -e "fetch('http://127.0.0.1:8081/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))"
WORKDIR /repo/apps/worker
CMD ["pnpm", "start"]
