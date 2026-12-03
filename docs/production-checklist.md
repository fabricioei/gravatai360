# Checklist de produção

## Infraestrutura

- [ ] VPS contratado (mín. 2 vCPU/4 GB), Ubuntu 24.04, atualizações automáticas de segurança
- [ ] SSH só com chave, root desabilitado, ufw com 22/80/443, fail2ban
- [ ] DNS de `gravatai360.com.br` e `www` apontando para o VPS
- [ ] `.env.production` preenchido com segredos fortes, `chmod 600`
- [ ] `docker compose up` sem erros; `migrate` concluído; certificado HTTPS emitido
- [x] Rotação de logs do Docker configurada (no `docker-compose.prod.yml`)
- [ ] Backups copiados para fora do VPS (`OFFSITE_S3_*`), `backup --now` sem erro; restauração testada
- [ ] Aviso de backup (`BACKUP_HEARTBEAT_URL`) ligado a um monitor que manda e-mail

## Aplicação

- [ ] Superadministrador criado e MFA ativo
- [ ] Nenhum registro com `origin = DEMO` no banco de produção
- [ ] Todas as informações públicas exibidas têm fonte e data
- [ ] Pelo menos uma integração legislativa e uma financeira validadas (critério do MVP)
- [x] Confirmação de e-mail e troca de senha por e-mail (código; ligam com `SMTP_*`)
- [ ] SMTP configurado (`SMTP_*`), SPF e DKIM no DNS
- [x] CSP com nonce (código, `apps/web/src/proxy.ts`)
- [x] Exportação e exclusão de conta pelo perfil (`/perfil/dados`)
- [x] Prazos de guarda automáticos (publicados em `/privacidade`)
- [ ] `pnpm verificar-lancamento` sem itens bloqueando (também em `/admin/lancamento`)
- [ ] Teste de intrusão básico
- [ ] Privacidade, termos e diretrizes revisados juridicamente; contatos publicados em `/sobre`
- [ ] Fotografia licenciada de Gravataí com crédito
- [ ] Lighthouse mobile ≥ 90 em desempenho e acessibilidade (local: 91–98 e 100; repetir no VPS)
- [ ] Monitoramento externo de `/api/health` com alerta
