# Relatório de testes — Fase 1 (02/12/2026)

Ambiente: Node 22.23, PostgreSQL 16.15 + PostGIS 3.4 + pgvector 0.6, Redis 7.0, Chromium (Playwright 1.63).

| Verificação                                      | Resultado          |
| ------------------------------------------------ | ------------------ |
| `pnpm lint` (8 pacotes)                          | aprovado, 0 avisos |
| `pnpm typecheck` (8 pacotes)                     | aprovado           |
| `prettier --check`                               | aprovado           |
| `pnpm build` (Next.js 16.4.6)                    | aprovado           |
| Drift schema × migrações (`prisma migrate diff`) | sem diferenças     |

## Unitários e integração — 46 aprovados

- `@g360/shared` (17): RBAC e hierarquia de concessão, MFA por papel, dinheiro em centavos (parse BR/US,
  arredondamento, variação), hash canônico, deduplicação, slug.
- `@g360/database` (6, banco real): extensões instaladas, auditoria imutável, NUMERIC(18,2), CHECK de valor
  negativo, unicidade fonte + id externo, similaridade vetorial em `vector(1024)`.
- `@g360/collectors` (4): circuit breaker, rate limit por host, User-Agent, 5xx abre o circuito.
- `@g360/worker` (8, banco + Redis reais): criação, idempotência, versionamento e concorrência de documentos;
  agendamento persistente criado/removido conforme pausa; intervalo mínimo; deduplicação por jobId; retry.
- `@g360/web` (11): proteção contra open redirect, navegação (5 itens no celular, 8 atalhos, 9 indicadores).

## End-to-end (Playwright) — 67 aprovados, 3 ignorados por decisão

Perfis: desktop 1366 px, Pixel 7, iPhone 14, celular 320 px, iPad.
Cenários: página inicial e estados vazios honestos; axe WCAG 2.2 AA na inicial e em 7 páginas; ausência de
rolagem horizontal; busca sem JavaScript; filtros com URL compartilhável; menu inferior com alvos ≥ 48 px;
27 rotas respondendo e 404; cabeçalhos de segurança; aumento de letras e modo escuro persistentes; cadastro com
papel Cidadão e bloqueio do painel com evento de segurança; anônimo redirecionado ao login; senha errada;
administrador obrigado a ativar MFA, login com segundo fator, concessão de papel com auditoria e restrição de
hierarquia (este último só em telas ≥ 640 px).

Problemas encontrados e corrigidos durante os testes: colunas de lockout do 2FA ausentes, contraste de badges
(warning/success/increase), regiões roláveis sem foco, layout do painel transbordando em tablet, ADMIN sem
permissão de gerenciar papéis embora a interface oferecesse a ação.

## Outros

- Standalone do Next.js servido com `node apps/web/server.js` (HTML, CSS e health 200).
- Worker iniciado; `/health` 200 e `/metrics` com 12 filas.
- Backup criptografado → restauração em banco separado → contagem conferida.
- `docker compose config` (dev/prod) e `caddy validate` válidos.

Não executado aqui: `docker build` das imagens (sem acesso a apt/npm dentro do build neste ambiente) — coberto pelo CI.

## Fase 2 (02/12/2026)

- Unitários/integração: 59 aprovados (shared 17, database 12, collectors 11, worker 8, web 11).
- E2E: 104 aprovados, 6 ignorados por decisão. Novos cenários:
  - páginas legislativas com dados fictícios carregados só no banco `_test`;
  - estado vazio;
  - axe e rolagem horizontal;
  - acompanhar;
  - importação simulada e aplicada;
  - publicação auditada;
  - arquivo inválido recusado.
- Corrigido durante os testes: seletor ambíguo no teste de perfil.
