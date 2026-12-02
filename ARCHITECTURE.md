# Arquitetura

## Visão geral

```
            Internet
               │ 443/80
          ┌────▼────┐
          │  Caddy  │  HTTPS automático, HSTS, compressão
          └────┬────┘
               │ rede "edge"
          ┌────▼────┐          ┌──────────────┐
          │   web   │──────────│   worker     │  BullMQ: 11 filas + DLQ
          │ Next.js │          │ (permanente) │  agendamento persistente
          └────┬────┘          └──────┬───────┘
               │ rede "internal" (sem saída)   │ saída só p/ fontes oficiais
     ┌─────────┼───────────┬──────────┘
┌────▼───┐ ┌───▼───┐ ┌─────▼─────┐ ┌────────┐
│Postgres│ │ Redis │ │   MinIO   │ │ backup │ pg_dump diário criptografado
│PostGIS │ └───────┘ │ (S3)      │ └────────┘
│pgvector│
└────────┘
```

Tudo roda em um VPS com Docker Compose (decisão do mantenedor). Workers nunca rodam em serverless.

## Decisões (ADRs)

**ADR-0001 — Monorepo pnpm + Turborepo.** Web, worker e pacotes compartilham tipos, RBAC e validações; um só
pipeline de CI.

**ADR-0002 — Hospedagem própria no VPS (Docker Compose + Caddy).** Substitui a sugestão inicial de Vercel. Web
usa `output: "standalone"`. Somente o Caddy expõe portas. A rede `internal` não tem saída para a internet; o
worker também está na `edge` para consultar fontes oficiais.

**ADR-0003 — Better Auth em vez de Auth.js.** Auth.js v5 continua em beta; Better Auth 1.7 é estável, tem
adaptador Prisma, MFA (TOTP + códigos de recuperação), rate limit e suporte a passkeys por plugin. Sessões em
banco, cookies `Secure`/`HttpOnly`/`SameSite=Lax`, proteção CSRF por verificação de origem.

**ADR-0004 — Prisma 7 com driver adapter (`@prisma/adapter-pg`).** Cliente preguiçoso: o build não precisa de
banco. Colunas PostGIS/pgvector como `Unsupported(...)`, acessadas via SQL parametrizado. Índices espaciais e
vetoriais são parciais (`WHERE … IS NOT NULL`) para não gerar drift; o CI falha se schema e migrações divergirem.

**ADR-0005 — Embeddings `vector(1024)` com HNSW (cosseno).** Dimensão compatível com modelos multilíngues
comuns. Trocar de modelo exige nova coluna/migração e reindexação.

**ADR-0006 — IA com RAG, citações e cálculos determinísticos.** A IA nunca calcula valores (usa
`@g360/shared/money`), trata documentos externos como dados e não como instruções, e toda interpretação sensível
passa por revisão humana. Regras em `packages/ai`.

**ADR-0007 — Nenhum dado fictício publicado.** `DataOrigin.DEMO` existe só para desenvolvimento e é filtrado em
produção; páginas sem integração validada mostram estado vazio explicando a dependência.

**ADR-0008 — Dinheiro em `NUMERIC(18,2)` e aritmética em centavos (`bigint`).** Estágios previsto,
arrecadado, empenhado, liquidado e pago são um enum explícito; `isConsolidatedTotal` e `isIntraBudget` evitam
dupla contagem.

**ADR-0009 — Rastreabilidade e versionamento.** Todo registro coletado guarda id externo, fonte, URL, datas, hash
SHA-256 canônico, versão, estado editorial e payload original. Mudança na origem gera nova `document_versions` e
volta o documento para validação. `audit_logs` é append-only por trigger.

**ADR-0010 — Multi-município.** `municipalities` + `municipalityId` nas entidades públicas; o slug ativo vem de
`SITE.municipalitySlug`.

## Autorização

RBAC definido em `packages/shared/src/rbac.ts` (fonte única) e espelhado nas tabelas `roles`, `permissions` e
`role_permissions` pelo seed. Toda página e server action do painel revalida no servidor: sessão, permissão e MFA.
ADMIN concede apenas papéis operacionais; SUPERADMIN concede todos; sempre resta ao menos um SUPERADMIN.
Representantes verificados (`representative_staff`) nunca alteram registros oficiais importados.

## Front-end

Mobile-first, modo claro padrão, modo escuro e escala de fonte (100–150%) persistidos no navegador, páginas
públicas estáticas sempre que possível (o menu do usuário é lido no cliente), busca e filtros funcionam sem
JavaScript (GET). Tokens de cor em `apps/web/src/app/globals.css`, ajustados para contraste AA.
