# Gravataí360

**Sua cidade. Seu dinheiro. Sua voz.** — A cidadania não termina nas eleições.

Plataforma independente, apartidária e gratuita de inteligência pública e participação popular, inicialmente para
Gravataí/RS e preparada para outros municípios.

> Situação atual: **Fase 1 (Fundação) concluída**. Nenhum dado público é exibido ainda — as páginas mostram estados
> vazios honestos até que as integrações oficiais sejam validadas (Fase 3). Veja [STATUS.md](STATUS.md).

## Estrutura

```
apps/web            Next.js 16 (App Router) — site público, autenticação e painel /admin
apps/worker         Worker permanente (BullMQ + Redis): agentes de coleta, filas, DLQ, health check
packages/database   Prisma 7 + PostgreSQL 16 (PostGIS, pgvector), migrações e seed de referência
packages/shared     RBAC, enums de domínio, validações Zod, dinheiro em centavos, hash de integridade
packages/ui         Componentes base (estilo shadcn/ui) com tokens da marca
packages/collectors Contrato dos coletores, cliente HTTP com rate limit e circuit breaker
packages/ai         Regras da assistente Gravi (implementação na Fase 6)
packages/config     ESLint e tsconfig compartilhados
infra/              Postgres (PostGIS+pgvector), Caddy (HTTPS), scripts de backup/restauração
```

## Rodar localmente

Requisitos: Node 22, pnpm 10, Docker.

```bash
cp .env.example .env && cp .env.example packages/database/.env
docker compose up -d                 # Postgres+PostGIS+pgvector, Redis, MinIO
pnpm install
pnpm db:deploy && pnpm db:seed       # migrações + município, papéis e fontes (sem dados públicos)
pnpm dev                             # web em http://localhost:3000 e worker
```

Primeiro superadministrador: crie a conta pelo site e rode
`pnpm --filter @g360/database grant-role -- seu@email SUPERADMIN`. O painel exige MFA (TOTP).

## Verificações

```bash
pnpm lint && pnpm typecheck && pnpm test && pnpm build
pnpm test:e2e        # Playwright: desktop, Android, iPhone, 320px, tablet + axe (WCAG 2.2 AA)
```

Os testes de integração usam `gravatai360_test` (variável `TEST_DATABASE_URL`) e o Redis DB 15.

## Documentação

[ARCHITECTURE](ARCHITECTURE.md) · [ROADMAP](ROADMAP.md) · [DATA_SOURCES](DATA_SOURCES.md) · [SECURITY](SECURITY.md) ·
[DEPLOY](DEPLOY.md) · [OPERATIONS](OPERATIONS.md) · [STATUS](STATUS.md) · [Agentes](docs/agents.md) ·
[APIs](docs/api.md) · [Relatório de testes](docs/test-report.md) · [Checklist de produção](docs/production-checklist.md)
