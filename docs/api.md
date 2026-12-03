# APIs

## Web (`apps/web`)

| Método   | Rota                                                   | Descrição                                                                                                                                 | Autenticação                 |
| -------- | ------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| GET      | `/api/health`                                          | `{status, db, latencyMs}`; 503 se o banco estiver indisponível                                                                            | pública                      |
| GET/POST | `/api/auth/*`                                          | Better Auth: `sign-up/email`, `sign-in/email`, `sign-out`, `get-session`, `two-factor/enable`, `two-factor/verify-totp`, `sign-in/social` | conforme rota                |
| GET      | `/sitemap.xml`, `/robots.txt`, `/manifest.webmanifest` | SEO e PWA                                                                                                                                 | pública                      |
| GET/POST | `/api/openbot/envios`                                  | OpenBot envia notas e sugestões (`g360.openbot/v1`) para a fila de revisão; GET confere token e fila. Ver docs/OPENBOT-ATUALIZACOES.md    | Bearer `OPENBOT_INBOX_TOKEN` |

Server actions (formulários, com validação Zod e verificação de origem):

- `submitCorrection` — `/correcoes`; limite 5/h por IP; honeypot.
- `grantRole`, `revokeRole` — `/admin/usuarios`; exige `roles.manage` + MFA; auditado.
- `setJobPaused` — `/admin/agentes`; exige `agents.operate` + MFA; auditado.

APIs públicas de dados (exportação CSV/JSON de transparência, consulta de representantes e projetos) entram nas
Fases 2 e 4 e serão documentadas aqui.

## Worker (`apps/worker`, somente rede interna)

| Método | Rota            | Descrição                                                      |
| ------ | --------------- | -------------------------------------------------------------- |
| GET    | `:8081/health`  | 200 se banco e Redis estão ok; 503 caso contrário              |
| GET    | `:8081/metrics` | JSON com contagens por fila (waiting, active, failed, delayed) |
