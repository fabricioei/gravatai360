# Fontes de dados

Estado em 02/12/2026: **PNCP e SICONFI têm coletores escritos a partir da documentação oficial**, com testes
simulados; a primeira consulta real é feita no VPS ([docs/VALIDACAO-VPS-FASE3.md](docs/VALIDACAO-VPS-FASE3.md)).
As demais fontes estão registradas no banco (`public_sources`) e ainda não alimentam nenhuma página.

| Fonte                   | URL informada                                      | Tipo esperado                   | Situação                       |
| ----------------------- | -------------------------------------------------- | ------------------------------- | ------------------------------ |
| Portal da Prefeitura    | https://gravatai.rs.gov.br/                        | HTML / notícias                 | A investigar                   |
| Prefeitura (Atende.Net) | https://gravatai.atende.net/                       | Transparência, Diário Oficial   | A investigar                   |
| Câmara (Atende.Net)     | https://camaragravatai.atende.net/                 | Proposições, votações, sessões  | A investigar                   |
| PNCP                    | https://pncp.gov.br/api/consulta                   | API pública de contratações     | Coletor pronto; validar no VPS |
| TCE-RS                  | https://tcers.tc.br/                               | Dados abertos                   | A investigar                   |
| IBGE                    | https://www.ibge.gov.br/                           | APIs de localidades e agregados | A investigar                   |
| SICONFI                 | https://apidatalake.tesouro.gov.br/ords/siconfi/tt | API de demonstrativos fiscais   | Coletor pronto; validar no VPS |
| TSE                     | https://dadosabertos.tse.jus.br/                   | Arquivos de dados abertos       | A investigar                   |

## Limitação encontrada na Fase 1

O ambiente de desenvolvimento em nuvem usado nesta fase **não tem acesso de rede** aos domínios
`gravatai.atende.net`, `camaragravatai.atende.net` e `servicodados.ibge.gov.br` (bloqueio do proxy de saída, não
das fontes). Por isso nenhum endpoint foi verificado e nenhum foi presumido. A investigação da Fase 3 será feita
a partir de um ambiente com acesso (VPS ou navegador no computador do mantenedor).

## Procedimento de validação (Fase 3)

Para cada fonte: confirmar endereço, documentação, termos de uso, robots.txt, limites de requisição, cobertura
temporal e formato; registrar exemplos reais; implementar o coletor em `packages/collectors` com testes usando
respostas gravadas; definir intervalo respeitando a fonte. Sem API ou arquivo estruturado, implementar
**importação manual auditável** (upload pelo painel, hash, versão e revisão humana).

Pendência conhecida: o código IBGE `4309209` usado no seed para Gravataí deve ser confirmado na API de localidades.

## Fase 2 — ferramentas para a validação

- `pnpm probe` (worker) sonda Câmara, Prefeitura, IBGE e TSE a partir do VPS e gera um relatório em Markdown.
  Respeita robots.txt e faz 2 s de intervalo por site.
- `pnpm tse:candidatos` converte o CSV oficial de candidatos do TSE em arquivo de importação com os eleitos. O
  endereço do arquivo vem do catálogo do TSE listado pela sonda e não é presumido.
- Enquanto não houver coletor, os dados entram pela importação manual auditável (docs/IMPORTACAO.md).

## Fase 3 — coletores

### PNCP (`pncp.contratacoes`, `pncp.contratos`)

Fonte: "Manual das APIs de Consultas PNCP", versão 1.0
(https://www.gov.br/pncp/pt-br/pncp/manuais/ManualPNCPAPIConsultasVerso1.0.pdf).

- URL base (seção 3.1): `https://pncp.gov.br/api/consulta`.
- Contratações (seção 6.3): `GET /v1/contratacoes/publicacao`.
  - Obrigatórios: `dataInicial` e `dataFinal` (AAAAMMDD), `codigoModalidadeContratacao` e `pagina`.
  - Usados também: `codigoMunicipioIbge=4309209` e `tamanhoPagina` (padrão 50, máximo 500).
- Contratos (seção 6.6): `GET /v1/contratos`.
  - Obrigatórios: `dataInicial`, `dataFinal` e `pagina`. Filtro: `cnpjOrgao`.
  - Não há filtro por município, então os CNPJs vêm dos órgãos das contratações de Gravataí, e cada registro
    tem `unidadeOrgao.codigoIbge` conferido.
- Envelope (seção 4.2): `data`, `totalRegistros`, `totalPaginas`, `numeroPagina`, `paginasRestantes`, `empty`.
  HTTP 204 significa sem registros.
- Modalidades (seção 5.2): 1 a 13, mapeadas para pregão, concorrência, dispensa etc.
- Limites: o manual não informa limite de requisições nem de intervalo de datas. Usamos 1 s entre chamadas,
  janelas de 30 dias e páginas de 500, ajustáveis em `collection_jobs.config`.
- Privacidade: `niFornecedor` com 11 dígitos (CPF) é mascarado no coletor, antes de qualquer gravação.
- Pendência: o manual não traz o endereço da página pública de cada contratação. O link usado é
  `linkSistemaOrigem` (quando https) ou a própria consulta à API.

### SICONFI (`siconfi.rreo`)

A página oficial (https://apidatalake.tesouro.gov.br/docs/siconfi/) é renderizada por JavaScript e não traz o
conteúdo em texto. Base e paginação foram confirmadas no código do pacote R "tesouror" (CRAN, `R/utils.R`).

- Base: `https://apidatalake.tesouro.gov.br/ords/siconfi/tt`.
- `GET /rreo` com `an_exercicio`, `nr_periodo` (1 a 6), `co_tipo_demonstrativo=RREO`,
  `no_anexo` (padrão `RREO-Anexo 01`) e `id_ente=4309209`.
- Paginação ORDS: `items`, `hasMore`, `offset`, `limit`. A próxima página usa `offset = offset + limit`.
- Campos conferidos em cada linha: `exercicio`, `periodo`, `cod_ibge`, `anexo`, `coluna`, `conta`.
  - Se faltar campo ou vier outro ente, a coleta falha sem gravar.
- Guarda um documento versionado por exercício, bimestre e anexo. A conversão para receitas e despesas fica para
  a Fase 4, a partir das colunas reais.
