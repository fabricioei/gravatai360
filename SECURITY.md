# Segurança e LGPD

## Implementado (Fase 1)

- HTTPS automático (Caddy) e HSTS; cookies `Secure` em produção, `HttpOnly`, `SameSite=Lax`.
- Cabeçalhos: CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP; sem `X-Powered-By`.
- CSRF: verificação de origem do Better Auth e das server actions do Next.js.
- Validação server-side com Zod em todas as entradas; Prisma com consultas parametrizadas.
- Rate limit de autenticação (login 5/min, cadastro 5/5 min por IP) e de pedidos de correção (5/h por IP); honeypot anti-bot.
- RBAC com 7 papéis; MFA (TOTP) obrigatório para papéis administrativos, revalidado em cada server action.
- Auditoria append-only (trigger no banco) e registro de eventos de segurança; IPs gravados apenas como hash.
- Proteção contra open redirect no retorno pós-login.
- Minimização: sem CPF, sem pergunta sobre voto, bairro opcional.
- Rede interna do Docker sem portas expostas; containers sem root; segredos só no `.env.production` do VPS.
- Backups diários criptografados com teste de restauração documentado.

## Pendente (Fases 5 e 7)

Feito na Fase 7: CSP com nonce, exportação e exclusão de conta pelo perfil, prazos de guarda automáticos, IP da
sessão só em hash. Também: confirmação de e-mail e troca de senha por link de uso único (ligam com SMTP). Pendente: antivírus no
upload, passkeys,
revisão jurídica de privacidade e termos, teste de intrusão.

## Relatar vulnerabilidade

Envie para o contato de segurança que será publicado em `/sobre`. Não teste contra produção sem autorização.
