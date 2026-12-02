# Status — 02/12/2026 (fim da Fase 1)

## Concluído

- Monorepo pnpm + Turborepo (`apps/web`, `apps/worker`, 6 pacotes), TypeScript strict.
- Banco PostgreSQL 16 + PostGIS + pgvector + pg_trgm + unaccent; schema com ~55 tabelas cobrindo todas as
  entidades da especificação, 3 migrações, seed de referência (município, 7 papéis, 19 permissões, 8 fontes).
- Integridade: auditoria append-only, deduplicação por fonte + id externo, hash canônico, versionamento de documentos.
- Autenticação Better Auth (e-mail/senha; Google e Apple quando configurados), MFA TOTP com códigos de recuperação.
- RBAC (superadministrador, administrador, editor, moderador, analista, representante verificado, cidadão).
- Design system com a paleta da marca, modo escuro, aumento de letras, menu inferior no celular, PWA (manifest e ícones).
- Página inicial completa (busca, sugestões, 8 atalhos, 9 indicadores, feed com filtros) e 26 páginas de módulos
  que explicam fase prevista e dependências; páginas institucionais (sobre, metodologia, fontes, status,
  correções com formulário funcional, privacidade e termos em minuta), sitemap, robots e Open Graph.
- Painel `/admin`: visão geral, fontes/integrações, agentes e filas (pausar/retomar), usuários e papéis
  (conceder/remover, auditado), correções, auditoria, eventos de segurança.
- Worker permanente BullMQ: 11 filas + DLQ, retry exponencial, rate limit, agendamento persistente sincronizado
  com o painel, agente de infraestrutura e health check.
- Docker Compose de produção para VPS (Caddy HTTPS, web, worker, migrate, Postgres, Redis, MinIO, backup) e CI.

## Efetivamente testado (neste ambiente)

- `pnpm lint`, `pnpm typecheck`, `pnpm build`, `prettier --check`: aprovados.
- 46 testes unitários/integração (banco e Redis reais): aprovados. Detalhes em [docs/test-report.md](docs/test-report.md).
- 67 testes E2E Playwright em 5 perfis (desktop, Android, iPhone, celular 320 px, tablet), incluindo axe WCAG 2.2 AA,
  cadastro, bloqueio do painel, MFA obrigatório, login com 2º fator e concessão de papel auditada: aprovados
  (3 cenários administrativos são executados só em telas ≥ 640 px, por decisão).
- Servidor standalone do Next.js (layout da imagem Docker) respondendo com CSS e health check.
- Worker iniciado contra Postgres e Redis reais, `/health` e `/metrics` respondendo.
- Backup criptografado e restauração em banco separado (ida e volta conferida).
- `docker compose config` (dev e prod) e `caddy validate`: válidos.
- CI no GitHub (fabricioei/gravatai360): lint, typecheck, testes, build, E2E e build das imagens Docker aprovados.

## Não testado

- Subida completa do Compose de produção num servidor real (as imagens web, worker e Postgres já são construídas
  no CI do GitHub; falta rodar o conjunto no VPS).
- Emissão de certificado HTTPS e acesso pelo domínio real.
- Login com Google/Apple (sem credenciais).

## Depende de credenciais / do mantenedor

VPS e SSH; DNS de gravatai360.com.br; SMTP; OAuth Google/Apple; chave de IA
(Fase 6); destino externo para backups; dados de "quem mantém e como é financiado"; contato do encarregado LGPD;
fotografia licenciada de Gravataí para a página inicial.

## Depende de dados externos

Todo conteúdo público (representantes, votações, finanças, licitações, obras, indicadores). Nenhuma fonte foi
validada; ver [DATA_SOURCES.md](DATA_SOURCES.md).

## Problemas conhecidos

- CSP ainda usa `'unsafe-inline'` para scripts (nonce na Fase 7).
- Rate limit do Better Auth em memória (adequado a uma instância; mover para Redis se escalar).
- Código IBGE de Gravataí no seed (`4309209`) precisa de confirmação na API do IBGE.
- Privacidade e termos são minutas sem revisão jurídica.

## Próximas prioridades

1. Fase 3 (investigação das fontes da Câmara e Prefeitura) em paralelo à Fase 2 (perfis com fontes verificadas).
2. Importação manual auditável no painel para fontes sem API.
