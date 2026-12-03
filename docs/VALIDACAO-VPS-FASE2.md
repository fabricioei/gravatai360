# Validação da Fase 2 no VPS

Execute estes passos no VPS, na pasta do repositório (`git pull` antes), porque o ambiente de desenvolvimento
em nuvem não alcança os portais da Câmara, da Prefeitura, do IBGE e do TSE.

Nenhum dos comandos abaixo publica dados:

- a sondagem só lê páginas públicas;
- o conversor do TSE só gera um arquivo;
- a importação deixa tudo "Aguardando revisão".

## 1. Atualizar a aplicação

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml logs --tail 50 migrate   # deve terminar com "All migrations have been successfully applied"
```

## 2. Sondar as fontes (Câmara, Prefeitura, IBGE, TSE)

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production \
  run --rm --no-deps -T worker pnpm -s probe > relatorio-fontes.md
```

Leva cerca de 15 minutos. O Atende.Net pede 10 segundos entre páginas (Crawl-delay do robots.txt) e a
sondagem respeita isso. Ela visita até 25 páginas por portal, começando pelas de licitações e contratos, e
não gasta o limite com CSS, scripts, imagens, links quebrados ou endereços bloqueados pelo robots.txt.
Para mudar o limite: `-e PROBE_MAX_PAGES=40` antes de `worker`.

O relatório traz:

- as páginas encontradas;
- os arquivos estruturados (CSV, JSON, XML, PDF);
- os indícios de API nos scripts;
- as regras de robots.txt;
- a confirmação do código IBGE de Gravataí;
- os arquivos de candidatos de 2024 listados no catálogo do TSE.

**Envie o arquivo `relatorio-fontes.md`**. É com ele que os coletores automáticos são escritos sem presumir
endpoints.

### 2b. Sondagem com navegador (portais montados por JavaScript)

O Atende.Net monta o menu e as listas com JavaScript, então a sondagem simples não enxerga os links. Esta
versão abre os portais num Chromium sem tela, como um visitante. Ela anota as chamadas que o próprio
portal faz (XHR/fetch: endereço, método, status e a **estrutura** do JSON, sem copiar dados) e segue os
links que aparecem depois de carregar, com licitações e contratos primeiro.

Ela respeita o robots.txt: não abre páginas bloqueadas, interrompe as chamadas do portal para endereços
bloqueados (`rot=`, `aca=` etc.) e só lista esses endereços no relatório. Também respeita o Crawl-delay.
Não preenche formulários nem clica em nada.

Na pasta do repositório no VPS (usa a imagem oficial do Playwright, cerca de 2 GB no primeiro download):

```bash
docker run --rm --ipc=host -v "$PWD/infra/probe-navegador:/sonda:ro" -w /tmp \
  mcr.microsoft.com/playwright:v1.63.0-noble \
  sh -c "npm i -s --no-audit --no-fund playwright-core@1.63.0 >/dev/null && node /sonda/probe-navegador.mjs" \
  > relatorio-navegador.md
```

Leva uns 5 minutos (12 páginas por portal, 10 s entre páginas). Para mais páginas, acrescente
`-e PROBE_MAX_PAGES=25` depois de `--ipc=host`. Para sondar outro endereço, coloque a URL no fim do
comando `node`. Mande o `relatorio-navegador.md`: as seções "Chamadas XHR/fetch" e "Chamadas
interrompidas pelo robots.txt" mostram de onde vêm os dados.

## 3. Gerar os eleitos de 2024 a partir do TSE

1. No relatório (seção "Verificações"), copie o endereço do arquivo `consulta_cand_2024` listado pelo catálogo do
   TSE. Copie também o endereço da página do conjunto de dados.
2. Baixe e extraia o CSV do Rio Grande do Sul:

```bash
mkdir -p ~/tse && cd ~/tse
curl -L -o consulta_cand_2024.zip "<ENDEREÇO DO ZIP LISTADO NO RELATÓRIO>"
python3 -c "import zipfile; zipfile.ZipFile('consulta_cand_2024.zip').extract('consulta_cand_2024_RS.csv')"
cd -
```

3. Converta para o formato de importação:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production \
  run --rm --no-deps -T -v ~/tse:/dados:ro worker \
  pnpm -s tse:candidatos /dados/consulta_cand_2024_RS.csv \
  --fonte "<ENDEREÇO DA PÁGINA DO CONJUNTO NO PORTAL DO TSE>" > eleitos-2024.json
```

A saída de erro mostra o resumo, por exemplo "prefeito 1, vice 1, vereadores N". Se aparecer "Colunas ausentes",
o formato do TSE mudou: nada foi gerado. Envie a mensagem.

### Votos e bens declarados (opcional, recomendado)

As páginas /prefeito, /vereadores e o perfil de cada eleito mostram o resultado oficial da eleição: situação,
número na urna, votos no município e a soma dos bens declarados ao TSE. Os votos e os bens vêm de dois outros
arquivos do mesmo portal:

- **Votos:** conjunto "Resultados" de 2024, arquivo "Votação nominal por município e zona"
  (`votacao_candidato_munzona_2024_RS.csv`);
- **Bens:** conjunto "Candidatos" de 2024, arquivo "Bens de candidatos" (`bem_candidato_2024_RS.csv`).

Baixe os dois ZIPs pelo portal, extraia o CSV do RS para `~/tse` e rode o conversor com os arquivos extras. Cada
um exige o endereço da página do conjunto de onde foi baixado, que vira o link "fonte" ao lado do número:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production \
  run --rm --no-deps -T -v ~/tse:/dados:ro worker \
  pnpm -s tse:candidatos /dados/consulta_cand_2024_RS.csv \
  --fonte "<PÁGINA DO CONJUNTO CANDIDATOS 2024>" \
  --votos /dados/votacao_candidato_munzona_2024_RS.csv --fonte-votos "<PÁGINA DO CONJUNTO RESULTADOS 2024>" \
  --bens /dados/bem_candidato_2024_RS.csv --fonte-bens "<PÁGINA DO CONJUNTO CANDIDATOS 2024>" \
  > eleitos-2024.json
```

- A saída de erro mostra quantas linhas de votos e de bens foram usadas.
- Em eleição com segundo turno, valem os votos do turno que definiu o resultado.
- Dos bens, só a soma e a quantidade são guardadas; a descrição de cada bem não entra no banco.
- Se aparecer "Colunas ausentes" em um dos arquivos extras, o nome das colunas não é o esperado (`SQ_CANDIDATO`,
  `NR_TURNO`, `QT_VOTOS_NOMINAIS`; `SQ_CANDIDATO`, `VR_BEM_CANDIDATO`). Nada é gerado: **envie a mensagem**.
- Os nomes dos arquivos e das colunas ainda não foram conferidos contra os arquivos reais, porque o ambiente de
  desenvolvimento não alcança o portal do TSE. A conferência do cabeçalho existe para isso.
- Quem já importou os eleitos pode importar de novo o arquivo completo: os perfis são atualizados e, se já
  estavam publicados, voltam para revisão.

### Fotos oficiais de candidatura (opcional)

Rode **depois do passo 4** (a importação grava o número do candidato no TSE em cada perfil):

1. No Portal de Dados Abertos do TSE, no conjunto **Candidatos - 2024**, baixe o arquivo de **fotos de
   candidatos do RS** e extraia em `~/tse/fotos`. O arquivo é grande: traz todos os candidatos do estado.
2. Simule primeiro. Nada é gravado e a saída lista quem teve foto encontrada:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production \
  run --rm --no-deps -T -v ~/tse:/dados:ro worker \
  pnpm -s tse:fotos /dados/fotos --fonte "<PÁGINA DO CONJUNTO CANDIDATOS 2024>" --simular
```

3. Rode de novo sem `--simular` para gravar.

- A foto é ligada pelo número sequencial do candidato (`SQ_CANDIDATO`) que aparece no nome do arquivo, com
  qualquer prefixo ou sufixo. Se a saída disser "sem foto na pasta" para todos, o nome dos arquivos não traz
  esse número: envie um exemplo de nome de arquivo.
- A imagem é regravada em WebP com no máximo 600 px, sem metadados, e fica no MinIO do próprio VPS.
- Perfil já publicado **volta para revisão**: confira a foto em `/admin/representantes` e publique de novo.
  Para evitar a segunda revisão, rode as fotos antes de publicar os perfis.
- Reimportar o arquivo dos eleitos não apaga a foto nem a biografia já gravadas.
- Não conferido com o arquivo real do TSE: o nome dos arquivos de foto.

## 4. Importar, conferir e publicar

1. Entre no painel com MFA e abra **/admin/importacao**.
2. Escolha `eleitos-2024.json` e clique em **1. Simular**. Confira as contagens e então clique em
   **2. Aplicar importação**.
3. Em **/admin/representantes**, abra cada nome:
   - Confira na página oficial da Câmara se a pessoa está **em exercício**.
   - Se não estiver, use **Marcar fora do exercício** (por exemplo, eleito licenciado).
   - Suplentes em exercício entram por um arquivo próprio, com a página da Câmara como fonte.
4. Só então clique em **Publicar**. As páginas /prefeito, /vereadores e /representantes/... passam a mostrar
   os dados, cada um com a fonte.

## 5. Conferência rápida

```bash
curl -s https://SEU_DOMINIO/api/health
curl -s https://SEU_DOMINIO/sitemap.xml | grep -c representantes
```

## O que ainda depende do relatório de fontes

Projetos, sessões, presenças e votos da Câmara entram:

- por coletor automático, se o relatório mostrar API ou arquivos estruturados; ou
- por importação manual no mesmo formato (`docs/IMPORTACAO.md`), montada a partir das páginas oficiais.
