# Deploy no VPS (Docker Compose)

> Nenhum deploy foi feito. Executar só com autorização do mantenedor. DNS e contratação de VPS são decisões dele.

## Requisitos do VPS

- Ubuntu 24.04 LTS (ou Debian 12), 2 vCPU / 4 GB RAM no mínimo (recomendado 4 vCPU / 8 GB), 60 GB SSD.
- Docker Engine 27+ com plugin Compose.
- Portas 80 e 443 liberadas; SSH só com chave; firewall (ufw) negando o resto.
- DNS: registros `A`/`AAAA` de `gravatai360.com.br` e `www` apontando para o VPS (o Caddy emite o certificado).

## Primeira instalação

```bash
git clone <repositório> /opt/gravatai360 && cd /opt/gravatai360
cp .env.production.example .env.production   # preencher; segredos com: openssl rand -base64 32
chmod 600 .env.production
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml logs -f migrate web worker
```

O serviço `migrate` aplica as migrações e o seed de referência a cada subida e encerra; `web` e `worker` só
iniciam depois dele. Em seguida, crie sua conta em `https://gravatai360.com.br/cadastrar` e promova-a:

```bash
docker compose -f docker-compose.prod.yml run --rm migrate pnpm grant-role -- seu@email SUPERADMIN
```

Ao entrar em `/admin`, o sistema exige ativar a verificação em duas etapas.

## Antes de divulgar

```bash
docker compose -f docker-compose.prod.yml run --rm migrate pnpm verificar-lancamento
```

Lista o que ainda bloqueia o lançamento (dados de demonstração, superadministrador sem MFA, fontes sem dados,
segredo fraco, HTTPS). A mesma conferência, com o backup, fica em `/admin/lancamento`.

## Atualização

```bash
git pull && docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
```

## Staging

Use um segundo diretório (ex.: `/opt/gravatai360-staging`) com `DOMAIN=staging.gravatai360.com.br`, outro
`.env.production` e `name:` diferente via `COMPOSE_PROJECT_NAME=gravatai360-staging`.

## O que depende do mantenedor

VPS contratado e acesso SSH; DNS do domínio; e-mail para o Let's Encrypt (`ACME_EMAIL`); SMTP para e-mails
(`SMTP_*`: confirmação de cadastro e troca de senha; configure SPF e DKIM);
credenciais OAuth Google/Apple (opcionais); chave do provedor de IA (Fase 6); local externo para cópia dos
backups (bucket S3 de outro provedor, `OFFSITE_S3_*`; ver OPERATIONS.md) e, opcionalmente, um monitor de
batimento para o aviso de backup (`BACKUP_HEARTBEAT_URL`).
