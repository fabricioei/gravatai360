# Contagem de visitas (Umami, sem cookies)

O site conta visitas com o [Umami](https://umami.is), instalado no próprio VPS. Não usa cookies, não guarda IP,
respeita "Não rastrear" e não manda nada para terceiros. Serve para saber quais páginas circulam e de onde as
pessoas chegam (`?origem=whatsapp|facebook|instagram|link|celular`, posto pelo botão Compartilhar).

## Como funciona

- Serviço `umami` no `docker-compose.prod.yml`, com `profiles: [analytics]`: só sobe com `--profile analytics`.
- Banco próprio `umami` dentro do mesmo Postgres (não mistura com o banco do portal).
- O site repassa só `/contagem/script.js` e `/contagem/api/send` ao Umami (`next.config.ts`). O painel do Umami
  fica em `127.0.0.1:3071` no VPS, acessível só por túnel SSH.
- O layout só põe o script na página quando `UMAMI_WEBSITE_ID` está preenchido. Vazio = nada muda.

## Ligar no VPS (uma vez)

Sempre com os três arquivos de compose, como todo comando no VPS (ver OPERATIONS.md):

```bash
cd /opt/gravatai360
C="docker compose -f docker-compose.prod.yml -f docker-compose.vps.yml --env-file .env.production"

# 1. Segredo do Umami no .env.production (não colar em chat)
echo "UMAMI_APP_SECRET=$(openssl rand -hex 32)" >> .env.production

# 2. Banco próprio
$C exec postgres sh -c 'psql -U "$POSTGRES_USER" -d "$POSTGRES_DB" -c "CREATE DATABASE umami"'

# 3. Subir o Umami (confira antes se a porta 3071 está livre: ss -ltn | grep 3071)
$C --profile analytics up -d umami
$C logs --tail=50 umami
```

Se a imagem `ghcr.io/umami-software/umami:v3.4.1` não existir mais, defina `UMAMI_IMAGE` no `.env.production`
com a versão atual publicada pelo projeto.

## Criar o site no painel

1. No seu computador: `ssh -L 3071:127.0.0.1:3071 root@<IP do VPS>` e abra `http://localhost:3071`.
2. Entre com `admin` / `umami` e **troque a senha na hora** (Settings → Profile).
3. Settings → Websites → Add website: nome `Gravataí360`, domínio `gravatai360.com.br`. Copie o _Website ID_.
4. No VPS: `echo "UMAMI_WEBSITE_ID=<id>" >> .env.production` e recrie o web:
   `$C up -d web` (a variável é lida em tempo de execução; não precisa de build novo).
5. Abra o site, navegue e confira as visitas chegando no painel.

## Desligar

Apagar `UMAMI_WEBSITE_ID` do `.env.production` e `$C up -d web`. Para parar o serviço: `$C --profile analytics stop umami`.
