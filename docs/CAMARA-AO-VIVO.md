# Câmara ao vivo

Quando a Câmara Municipal de Gravataí transmite uma sessão no YouTube (canal oficial
[@CâmaraMunicipaldeGravataí](https://www.youtube.com/@C%C3%A2maraMunicipaldeGravata%C3%AD), id
`UC-fyfw7PSa-WFhfNbMwkWcw`, conferido em 08/12/2026), o site mostra:

- uma faixa fina **AO VIVO** no topo de todas as páginas, com link para `/ao-vivo`;
- a página `/ao-vivo` com o player (YouTube em modo de privacidade aprimorada, `youtube-nocookie.com`), que
  só carrega quando a pessoa toca em "Assistir". Fora do ao vivo, a página mostra a última sessão transmitida.

Fora do ao vivo, sem chave ou com qualquer erro, a faixa não aparece (falha silenciosa).

## Como detecta

Só pela **YouTube Data API v3**, no servidor (`apps/web/src/lib/camara-live.ts`), nunca no navegador do
visitante. Não lemos páginas nem o feed RSS do YouTube (o robots.txt proíbe `/feeds/videos.xml`).

1. `playlistItems.list` da lista de envios do canal (`UU…`): os 8 vídeos mais recentes (o ao vivo aparece ali);
2. `videos.list` desses vídeos: ao vivo = `liveBroadcastContent: "live"` com início e sem fim.

Cada chamada custa 1 unidade. Cache em memória: 1 min durante o ao vivo, 2 min fora dele, 1 min após erro.
No máximo ~2.900 unidades/dia (cota gratuita: 10.000/dia).

## Ligar no VPS

1. Google Cloud Console → crie um projeto (ou use um existente) → "APIs e serviços" → ative
   **YouTube Data API v3** → "Credenciais" → "Criar credenciais" → **Chave de API**.
2. Restrinja a chave: "Restrições de API" → só YouTube Data API v3. (Restrição por IP opcional: 79.143.191.40.)
3. No VPS, em `/opt/gravatai360/.env.production`: `YOUTUBE_API_KEY=<chave>` (nunca no chat nem no git).
4. Recrie o web com o compose completo (prod + vps + `--env-file .env.production`).

`CAMARA_LIVE_ENABLED=false` desliga sem apagar a chave. `CAMARA_YOUTUBE_CHANNEL_ID` troca o canal.
Para ver a faixa no computador de desenvolvimento: `CAMARA_LIVE_DEMO_VIDEO=<id de 11 caracteres>` (ignorado em produção).
