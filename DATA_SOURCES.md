# Fontes de dados

Estado em 02/12/2026: **PNCP e SICONFI têm coletores escritos a partir da documentação oficial**, com testes
simulados; a primeira consulta real é feita no VPS ([docs/VALIDACAO-VPS-FASE3.md](docs/VALIDACAO-VPS-FASE3.md)).
As demais fontes estão registradas no banco (`public_sources`) e ainda não alimentam nenhuma página.

| Fonte                   | URL informada                                      | Tipo esperado                   | Situação                       |
| ----------------------- | -------------------------------------------------- | ------------------------------- | ------------------------------ |
| Portal da Prefeitura    | https://gravatai.rs.gov.br/                        | HTML / notícias                 | A investigar                   |
| Prefeitura (Atende.Net) | https://gravatai.atende.net/                       | Transparência, Diário Oficial   | APIs oficiais; telas só link   |
| Câmara (Atende.Net)     | https://camaragravatai.atende.net/                 | Proposições, votações, sessões  | Só link (robots.txt proíbe)    |
| PNCP                    | https://pncp.gov.br/api/consulta                   | API pública de contratações     | Coletor pronto; validar no VPS |
| TCE-RS (LicitaCon)      | https://dados.tce.rs.gov.br/                       | Dados abertos (CKAN, ZIP/CSV)   | Coletor pronto; validar no VPS |
| IBGE                    | https://servicodados.ibge.gov.br/api/v3/agregados  | APIs de localidades e agregados | Coletor `ibge.agregados`       |
| SICONFI                 | https://apidatalake.tesouro.gov.br/ords/siconfi/tt | API de demonstrativos fiscais   | Coletor pronto; validar no VPS |
| TSE                     | https://dadosabertos.tse.jus.br/                   | Arquivos de dados abertos       | A investigar                   |
| Legislação (CESPRO)     | https://gravatai.cespro.com.br/                    | Leis e decretos (JSON)          | Coletor pronto; validar no VPS |

## Atende.Net (Prefeitura e Câmara): telas não, APIs oficiais de dados abertos sim

A sondagem com navegador no VPS (02/12/2026) mostrou que os dados de transparência do Atende.Net chegam por
`POST atende.php?rot=1&aca=90&processo=processaDados`, e o robots.txt dos dois portais proíbe `rot=`, `aca=` e
`processo=`. Decisão: **as telas de consulta do Atende.Net não são lidas**. Em 09/12/2026 o botão "Consultar" dos
itens (ex.: Obras) passou a pedir verificação anti-robô (Cloudflare), que não é contornada.

Conferido em 09/12/2026 pelo navegador do mantenedor: o próprio Portal da Transparência da Prefeitura publica, no
grupo "Acesso à Informação > API Dados Abertos", APIs oficiais documentadas. O robots.txt
(`Disallow: /recurso*`, `/ged/*`, `?rot=`, `?aca=`, `?processo=`, `?file=`; `Crawl-delay: 10`) não proíbe `/api/`.

| API                                | Endereço                                                                                          | Coletor           |
| ---------------------------------- | ------------------------------------------------------------------------------------------------- | ----------------- |
| Contabilidade: despesas por credor | `GET /api/WCPDadosAbertos/despesas?dataInicial=DD/MM/AAAA&dataFinal=DD/MM/AAAA` (mesmo exercício) | `atende.despesas` |
| Pessoal: funcionários              | `GET /api/transparencia-pessoal-funcionarios?tipoBusca=1&pagina=N`                                | `atende.pessoal`  |
| Suprimentos                        | "Não existem endpoints ativos" para a Prefeitura                                                  | —                 |

Também documentados e ainda não usados: `/despesaRestos`, `/despesasOrcadas`, `/receitas`, `/receitasOrcadas`.

- Os dois coletores leem o robots.txt a cada execução e param se `/api/` passar a ser proibido; um pedido a cada
  10 s (Crawl-delay). Resposta que não for JSON (ex.: página de verificação) para a coleta sem gravar.
- `atende.despesas`: valores acumulados no ano por órgão, unidade, fonte de recurso e credor; relê o exercício
  anterior e o atual (`startYear` define a primeira carga). Projeção em `expenses` (empenhado líquido, liquidado,
  pago) ligada a `suppliers` pelo CNPJ. **Credor pessoa física nunca é gravado**: os valores entram somados por
  órgão/unidade/fonte, só com a quantidade de credores. Página: `/transparencia/pagamentos` e a página do fornecedor.
- `atende.pessoal`: lê todas as páginas e grava **só totais** (por cargo, lotação, regime, classificação e forma de
  investidura; salário base mínimo, mediana e máximo por cargo). Nome, matrícula, CPF, local e horário não são
  gravados. Total parcial (passou de `maxPages`) não é gravado. Página: seção "Quadro de pessoal" em `/folha`.
- **Pendente:** conferir a resposta real no VPS (`pnpm coletar atende.despesas` e `pnpm coletar atende.pessoal`, sem
  `--gravar`); o formato usado é o da documentação publicada no portal. As tarefas nascem desligadas.
- Sem API (só nas telas com verificação): obras com % de conclusão, obras paralisadas, diárias, frota, parcerias
  (Lei 13.019), convênios, emendas parlamentares, listas de espera e dívida ativa. Caminho: pedido pela LAI.

## Câmara Municipal — site próprio (`cmgravatai.rs.gov.br`): leitura assistida, sem coletor

Conferido em 03/12/2026 pelo navegador do mantenedor:

- As páginas de sessão (`/sessoes`, `/sessao/...`) publicam presença, matérias apresentadas, matérias votadas
  (autor, ementa, resultado) e, quando há registro, **o voto de cada vereador** ("como votou cada vereador").
  Requerimentos da pauta costumam ser votados em bloco, com um registro só.
- O site usa verificação anti-robô (Cloudflare Turnstile): acesso automatizado recebe "Verificação de
  segurança". **Não há coletor e a verificação não é contornada.**
- O robots.txt proíbe `/documento` e `/documentos` (páginas e listas de matérias). O portal só guarda o link.
- Decisão: as sessões são lidas com uma pessoa no navegador, em volume e ritmo humanos, e convertidas com
  `pnpm -s camara:sessoes` para o formato de importação manual (docs/IMPORTACAO.md). Para atualização contínua
  o caminho é pedir à Câmara acesso autorizado ou os dados em arquivo.

## Leis e decretos — Portal de Legislação do Município (`cespro.legislacao`)

Conferido em 03/12/2026 pelo navegador do mantenedor:

- É o portal oficial de legislação ligado pela Prefeitura: o menu "LEGISLAÇÃO" de `gravatai.atende.net/cidadao`
  aponta para `https://gravatai.cespro.com.br/` (sistema CESPRO). Traz 34.086 normas, com a situação de cada uma
  (em vigor, revogada, revogada tacitamente, vigência esgotada, sem efeito, inconstitucional).
- `robots.txt` de `gravatai.cespro.com.br` vem vazio; o de `cespro.com.br` só proíbe `/cgi-bin/` e `/wusage`. Não há
  CAPTCHA nem anti-robô na pesquisa (o reCAPTCHA da página é só do formulário "Seguir município"). O coletor lê os
  dois robots.txt a cada execução e para se a regra mudar.
- A página de pesquisa é montada por JavaScript a partir de
  `POST https://cespro.com.br/_data/api.php?<parâmetros da pesquisa>&operacao=content-pesquisa` com corpo
  `{"ID": 7545, "lmdp": 0}`. A resposta JSON traz `dados_legislacao_resultado_pesquisa_json` (50 por página: `id`,
  `ds_title`, `ds_resumo`, `ds_status`, `ds_status_link_title`, `ds_link`) e `dados_paginacao_resultado_new`.
- Tipos usados (`cdTipo`): 23490 Leis Municipais (6.573), 23491 Leis Complementares (16), 23480 Emendas à Lei
  Orgânica (26), 23500 Decretos Municipais (27.467). Portarias e resoluções ficam de fora.
- Guardamos só o que a listagem oficial publica: número, data do ato (do título), ementa, situação com o detalhe
  ("Revogada pela Lei Municipal nº 4.416, de 17.12.2021") e o link para o texto integral, que fica na fonte.
- Ritmo: 1 pedido a cada 3 s. A coleta diária lê as primeiras páginas de cada tipo; a cada 7 dias relê tudo
  (cerca de 690 pedidos, perto de 1 hora) para atualizar revogações de normas antigas.
- Normas novas entram publicadas (origem AUTOMATED). O painel pode tirar uma do ar e a coleta não desfaz.
  Lei ou decreto importado à mão é completado com a situação oficial, sem trocar o link do editor.
- O portal da Câmara (`cmgravatai.rs.gov.br/documentos/tipo:leis-municipais-3`) tem as mesmas leis, mas o
  robots.txt proíbe `/documento(s)` e há Turnstile; não é coletado.
- **Validar no VPS:** o pedido sai do VPS sem cabeçalhos de navegador; a simulação (`pnpm coletar cespro.legislacao`,
  sem `--gravar`, lê só a primeira página de cada tipo) confirma que o servidor responde igual.

## LicitaCon / TCE-RS (`tcers.licitacon.licitacoes`)

- Catálogo: https://dados.tce.rs.gov.br (CKAN). Cada órgão tem o conjunto "Licitações <ÓRGÃO>" com um ZIP em
  `https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/<CD_ORGAO>.csv.zip` (ex.: Canoas, 44500),
  atualizado semanalmente, com 14 arquivos CSV do leiaute LicitaCon mais o campo `CD_ORGAO`.
- Colunas: "LicitaCon Manual do leiaute do e-Validador" 1.4
  (https://tcers.tc.br/repo/cex/licitacon/cpt/eValidador_LicitaCon_Manual_Leiaute_1.4.pdf), tabela LICITACAO.
  Chave da licitação: `NR_LICITACAO + ANO_LICITACAO + CD_TIPO_MODALIDADE`. Valores com vírgula decimal, datas
  DD/MM/AAAA, CPF identificado por `TP_DOCUMENTO = F`.
- Os órgãos de Gravataí são achados pela busca padrão do CKAN (`/api/3/action/package_search`), filtrando
  títulos "Licitações ..." com "GRAVATAI". Também dá para fixar os códigos em `config.orgaos`.
- **Não confirmado ainda** (só no VPS): separador e codificação dos CSV de dados abertos (o leitor detecta),
  nome exato do arquivo dentro do ZIP (o leitor aceita LICITACAO ou LICITACOES) e os códigos dos órgãos de
  Gravataí.
- Por padrão, coleta licitações dos últimos 5 anos (`config.desdeAno` muda). Quando a mesma licitação já veio
  do PNCP (mesmo processo, ano e modalidade), mantém a do PNCP e conta como duplicata.
- O LicitaCon não informa data de publicação; a data de abertura vai para "Abertura das propostas".
- Contratos (`tcers.licitacon.contratos`): ZIP em `/dados/licitacon/contrato/orgao/<código>.csv.zip`, com 9
  tabelas. Colunas conferidas no arquivo real (VPS, 02/12/2026): CSV com vírgula, BOM UTF-8 e cabeçalho na
  primeira linha. Usa `contrato.csv` (número/ano, vigência, `VL_CONTRATO`, `DT_ASSINATURA`, `DS_OBJETO`,
  documento do contratado e `LINK_LICITACON_CIDADAO`, que vira o link da fonte), `pessoas.csv` (só o nome e o
  tipo de pessoa; endereço, telefone e e-mail **não** são guardados) e `alteracao.csv` (aditivos: acréscimo,
  redução e novo prazo). O contrato é ligado à licitação do LicitaCon pela chave
  `NR_LICITACAO + ANO_LICITACAO + CD_TIPO_MODALIDADE`, então convém coletar as licitações antes. Contrato que já
  veio do PNCP (mesmo fornecedor, valor e data de assinatura) não é duplicado.
- Itens das licitações: `item.csv` do mesmo ZIP do órgão. Colunas conferidas no arquivo real do órgão 49100
  (PM de Gravataí) pelo navegador em 03/12/2026: `NR_LOTE`, `NR_ITEM`, `DS_ITEM`, `QT_ITENS`, `SG_UNIDADE_MEDIDA`,
  `VL_UNITARIO_ESTIMADO`, `VL_UNITARIO_HOMOLOGADO`, `TP_RESULTADO_ITEM`, `PC_BDI_ESTIMADO`, `PC_BDI_HOMOLOGADO`
  (ponto decimal; `TP_DOCUMENTO`/`NR_DOCUMENTO` aparecem duas vezes no cabeçalho e não são guardados).
- Referência de preço (`tcers.licitacon.precos`): conjuntos "Licitações Consolidado <ano>"
  (`/dataset/licitacoes-consolidado-<ano>`, ZIP `/dados/licitacon/licitacao/ano/<ano>.csv.zip`, ~300 MB, mesmas
  14 tabelas). O servidor aceita `Range`, então o coletor lê só `item.csv` (~90 MB compactado) e
  `licitacao.csv` (~25 MB, nome do órgão e `LINK_LICITACON_CIDADAO` de cada compra usada). Conferido em
  03/12/2026. Metodologia: mediana do preço homologado do mesmo item (descrição e unidade normalizadas) em
  outros órgãos do RS, no ano da licitação e no anterior; alerta a partir de +25% com ao menos 5 compras de
  3 órgãos e dispersão q3/q1 ≤ 3 (`packages/shared/src/price-reference.ts`, página `/licitacoes/precos`).
  Teste com o consolidado 2025 real: 1,4 milhão de itens lidos; dos 3.193 itens comparáveis de Gravataí em
  2025, 123 tinham base suficiente e 12 ficaram acima da referência.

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

Código IBGE de Gravataí `4309209` conferido em 03/12/2026 na API de localidades do IBGE.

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
- Atraso: a API é lenta e cada execução dura no máximo 60 min, então a carga histórica avança alguns meses
  por vez. Quando o cursor está mais de 90 dias atrás de hoje, cada execução consulta **primeiro os últimos
  45 dias** e só depois continua o histórico (`recentDays`, padrão 45; 0 desliga). Assim as contratações
  atuais aparecem no site desde a primeira execução, sem esperar a fila de 2025 terminar.
- Publicação repetida: a Prefeitura publica parte das compras duas vezes (Portal de Compras Públicas, objeto
  com o prefixo "[Portal de Compras Públicas] - ", e o sistema da secretaria, com outro processo). Depois de cada
  `pncp.contratacoes`, `linkPncpTwins` junta o par quando é único e tem mesmo CNPJ, ano, modalidade, objeto (sem
  o prefixo), valor estimado (até R$ 1,00 de diferença) e publicação com até 7 dias de diferença. A do Portal
  fica nas listas e totais; a outra continua acessível e as duas páginas mostram os dois links oficiais.
- Página pública da contratação: `https://pncp.gov.br/app/editais/<cnpj>/<anoCompra>/<sequencialCompra>`
  (conferido em 04/12/2026).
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
- Guarda um documento versionado por exercício, bimestre e anexo. Coleta os Anexos 01 e 02 (config `anexos`
  troca a lista).
- Formato real conferido em 03/12/2026 na resposta de Gravataí (2025, 6º bimestre), lido pelo navegador:
  - Campos: exercicio, demonstrativo, periodo, periodicidade, instituicao, cod_ibge, uf, populacao, anexo, esfera,
    rotulo, coluna, cod_conta, conta, valor.
  - Anexo 01 (receitas): colunas `PREVISÃO INICIAL`, `PREVISÃO ATUALIZADA (a)`, `No Bimestre (b)`, `% (b/a)`,
    `Até o Bimestre (c)`, `% (c/a)`, `SALDO (a-c)`; total em `cod_conta = ReceitasExcetoIntraOrcamentarias`;
    grupos com nome em maiúsculas (ex.: `RECEITAS CORRENTES`), detalhes em minúsculas (ex.: `Impostos`).
  - Anexo 02 (despesas por função): `cod_conta = RREO2TotalDespesas` em todas as linhas; a conta é a função
    (ex.: `Saúde`) seguida das subfunções (ex.: `Atenção Básica`, `FU10 - Administração Geral`). Colunas
    conferidas: `DOTAÇÃO INICIAL`, `DOTAÇÃO ATUALIZADA (a)`; as de empenho e liquidação são lidas pelo nome
    quando aparecem.
- Páginas: `/transparencia/receitas` (Anexo 01) e `/transparencia/despesas` (Anexo 02). Funções reconhecidas
  pela lista oficial da Portaria MOG nº 42/1999; nada é somado nem recalculado.

### SICONFI (`siconfi.comparativo`)

Fechamento do último ano encerrado (RREO 6º bimestre, Anexos 01 e 02; RGF Anexo 02 do 3º quadrimestre, ou do 2º
semestre se a cidade for semestral) de Gravataí (4309209), Cachoeirinha (4303103), Canoas (4304606), Portão
(4314803), Novo Hamburgo (4313409), São Leopoldo (4318705) e Viamão (4323002). Códigos conferidos em 03/12/2026 na
API de localidades do IBGE (`/api/v1/localidades/municipios/{id}`). A população usada no "por habitante" é o campo
`populacao` das linhas do SICONFI. Página: `/comparar-cidades`.

### SICONFI (`siconfi.dca`)

Declaração de Contas Anuais, Anexo I-C (receita realizada por natureza), dos 5 últimos exercícios encerrados.
`GET /dca` com `an_exercicio`, `no_anexo=DCA-Anexo I-C` e `id_ente`. Formato conferido em 03/12/2026 na resposta
real de Gravataí (2024): campos exercicio, instituicao, cod_ibge, uf, anexo, rotulo, coluna, cod_conta, conta,
valor e populacao; colunas "Receitas Brutas Realizadas", "Deduções - FUNDEB" e "Outras Deduções da Receita".
Contas usadas: ISSQN `RO1.1.1.4.51.1.0`, IPTU `RO1.1.1.2.50.0.0`, ITBI `RO1.1.1.2.53.0.0`. O RREO Anexo 01 não
detalha o ISS (só o total "Impostos"), por isso a DCA. Páginas: `/impostos/iss` e `/indicadores` (que também usa
o RREO do 6º bimestre e o RGF Anexo 02 de cada ano). Para mais anos no RREO, configure `exercicios` na tarefa
`siconfi.rreo` no painel.

### SICONFI (`siconfi.rgf`)

Relatório de Gestão Fiscal do Poder Executivo, conferido em 03/12/2026 na resposta real de Gravataí (2025, 3º
quadrimestre), lido pelo navegador:

- `GET /rgf` com `an_exercicio`, `in_periodicidade` (`Q`; municípios pequenos podem usar `S`), `nr_periodo`,
  `co_tipo_demonstrativo=RGF`, `no_anexo`, `co_esfera=M`, `co_poder=E`, `id_ente=4309209`. Paginação ORDS igual
  à do RREO (`items`, `hasMore`, `limit` 5000, `offset`).
- Campos: exercicio, periodo, periodicidade, instituicao, cod_ibge, uf, co_poder, populacao, anexo, esfera,
  rotulo, coluna, cod_conta, conta, valor.
- Anexo 01 (pessoal): colunas mensais `<MR-11>` … `<MR>`, `TOTAL (ÚLTIMOS 12 MESES) (a)` e `Valor` (receita e
  limites). Contas usadas: `DespesaComPessoalBruta`, `DespesaComPessoalAtivoBruta`,
  `DespesaComPessoalInativoEPensionistasBruta`, `DespesaComPessoalLiquida`, `ReceitaCorrenteLiquidaLimiteLegal`.
  As linhas finais de limites (percentual sobre a RCL, máximo, prudencial, alerta) não foram lidas por inteiro;
  a página mostra essas linhas exatamente com as colunas que vierem.
- Anexo 02 (dívida): colunas `SALDO DO EXERCÍCIO ANTERIOR` e `Até o 1º/2º/3º Quadrimestre`. Contas usadas:
  `DividaConsolidada`, `DividaConsolidadaLiquida`, `PercentualDaDCLSobreARCL`,
  `LimiteDefinidoPorResolucaoDoSenadoFederal`, `LimiteDeAlerta`.
- Páginas: `/transparencia/dividas` (Anexo 02) e `/transparencia/servidores` (Anexo 01). Só totais; nenhum dado
  individual de servidor.
- Câmara (`co_poder=L`): conferido em 03/12/2026 (2025, 3º quadrimestre): 143 linhas, instituição "Câmara de
  Vereadores de Gravataí - RS", mesmas contas e colunas do Anexo 01. O coletor busca por padrão os dois poderes
  (config `poderes`, padrão `["E","L"]`); a Câmara só tem o Anexo 01, gravado como `rgf-camara:<ano>:<período>:<anexo>`.
  Valores reais de referência (12 meses até dez/2025, despesa bruta com pessoal): Prefeitura R$ 675.501.472,40;
  Câmara R$ 21.674.144,17.

## Folha de pagamento (`/folha`)

- Custo total: despesa bruta com pessoal (RGF Anexo 01) da Prefeitura e da Câmara, no mesmo período. Inclui
  salários e vantagens, contribuição patronal, aposentadorias e pensões. A média mensal é o total de 12 meses ÷ 12
  (conta nossa, dita na página). Só soma os dois órgãos quando os relatórios são do mesmo período.
- Valores por cargo (`packages/shared/src/payroll.ts`), lidos no Portal de Legislação (CESPRO) em 03/12/2026, todos
  vigentes desde 01/01/2026, brutos e sem vantagens pessoais:
  - Decreto 23.891/2026: prefeito R$ 28.936,07; vice R$ 20.255,24; secretários, procurador-geral e chefe de
    gabinete R$ 15.272,83; CC 1 a CC 10 de R$ 2.879,66 a R$ 12.141,26.
  - Lei 4.761/2024 (subsídios 2025–2028: vereador R$ 14.660,04) + Lei 5.003/2025 (revisão de 4,18% dos
    vereadores a partir de jan/2026) = R$ 15.272,83 (mesmo valor do secretário, que tinha a mesma base).
  - Decreto 23.889/2026: professor e professor de educação infantil, 20 h semanais, níveis I-M a V-M, de
    R$ 2.535,64 a R$ 3.579,26 (única jornada da tabela para o cargo).
- Atualização anual: em janeiro saem os decretos "FIXA TABELAS DE REMUNERAÇÃO" (índice "Agentes Políticos >
  Fixação de Subsídios" do CESPRO) e a lei de revisão da Câmara; trocar valores, links e `PAY_REFERENCE_YEAR`.
- Não disponível sem contornar bloqueio: quantidade de pessoas por cargo, médias efetivamente pagas e salários
  individuais (portais Atende.Net, robots.txt proíbe) e tabelas dos servidores da Câmara. O TCE-RS (dados abertos)
  só tem a gestão fiscal agregada, igual ao RGF. Caminho: pedido pela LAI ou arquivo oficial pela importação manual.

### IBGE (`ibge.agregados`)

API de agregados do SIDRA, aberta e sem chave (conferida no navegador em 09/12/2026):
`GET https://servicodados.ibge.gov.br/api/v3/agregados/{tabela}/periodos/all/variaveis/{variavel}?localidades=N6[4309209]`.
Séries: tabela 6579/var. 9324 (população estimada), 4714/93, 6318 e 614 (Censo 2022: população, área em km² e
densidade) e 5938/37 (PIB a preços correntes, em mil reais; gravado em reais). Cada ano vira um registro em
`indicators` (chaves `ibge.*`, origem AUTOMATED, publicado). Valores revisados pelo IBGE são atualizados; um
indicador arquivado no painel não volta. Página: seção "Gravataí pelo IBGE" em `/indicadores`. Tarefa semanal.
