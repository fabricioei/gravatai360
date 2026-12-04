# Validação da Fase 3 no VPS (coletores PNCP e SICONFI)

O ambiente de desenvolvimento em nuvem não alcança `pncp.gov.br` nem `apidatalake.tesouro.gov.br`. Os coletores
foram escritos a partir da documentação oficial e testados com respostas simuladas no formato documentado. A
primeira consulta real acontece no VPS, com os passos abaixo.

As três tarefas nascem **desligadas**. Nada roda sozinho até você ligar no painel.

## 1. Atualizar

```bash
git pull
docker compose -f docker-compose.prod.yml --env-file .env.production up -d --build
docker compose -f docker-compose.prod.yml logs --tail 20 migrate   # termina com "3 tarefas de coleta (desligadas)"
```

## 2. Simular (não grava nada)

```bash
C="docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps -T worker"
$C pnpm -s coletar pncp.contratacoes > simulacao-pncp.json
$C pnpm -s coletar siconfi.rreo > simulacao-siconfi.json
$C pnpm -s coletar siconfi.rgf > simulacao-rgf.json
$C pnpm -s coletar siconfi.dca > simulacao-dca.json
```

- O PNCP exige uma consulta por modalidade (13) e por janela de 30 dias, a partir de 01/01/2025, com 1 segundo
  entre chamadas. A primeira simulação leva alguns minutos.
- A saída mostra quantos registros vieram (`seen`) e os 5 primeiros (título e link).
- Se aparecer "Falhou", a mensagem diz o motivo (HTTP, formato inesperado, rede). **Envie o arquivo ou a
  mensagem.**

`pncp.contratos` consulta os CNPJs dos órgãos descobertos nas licitações gravadas, somados aos CNPJs fixos de
`cnpjsBase` na configuração da tarefa. O seed já inclui o CNPJ do MUNICIPIO DE GRAVATAI (87.890.992/0001-58),
conferido no cadastro de órgãos do PNCP (`/api/pncp/v1/orgaos/87890992000158`, validado). A Câmara e as
autarquias entram pela descoberta depois do passo 3; para fixar outro órgão, acrescente o CNPJ conferido em
`cnpjsBase` no painel.

Limites oficiais da API de Consultas do PNCP (especificação em `https://pncp.gov.br/api/consulta/v3/api-docs`):
`tamanhoPagina` vai de 10 a 50 em `/v1/contratacoes/publicacao` e de 10 a 500 em `/v1/contratos`. O coletor
ajusta sozinho qualquer `pageSize` da configuração a esse intervalo. Antes desta correção as contratações eram
pedidas com 500 por página, o que fazia a API responder HTTP 400, e os contratos falhavam em cascata por não
haver CNPJ descoberto.

### API lenta do PNCP

Em produção a API de Consultas do PNCP leva dezenas de segundos por consulta e às vezes fecha a conexão. O
coletor trata isso assim:

- tempo limite de 90 s por página (as outras fontes continuam com 30 s);
- em tempo limite, conexão fechada, HTTP 429 ou 5xx, tenta de novo após 5 s, 20 s e 60 s. Erro de parâmetro
  (HTTP 400) não é repetido;
- a carga é feita por janelas de datas. Uma janela que continua falhando depois das retentativas é pulada e
  a coleta segue com as outras. O que veio é gravado, a execução aparece como **Parcial** com o aviso "Coleta
  parcial do PNCP: ..." listando as janelas puladas, e a próxima execução retoma da primeira janela pendente
  (regravar o que já veio não duplica). A execução também para de forma limpa após 3 janelas seguidas sem
  resposta, quando o circuito abre ou ao passar de 60 minutos. A carga inicial desde 01/01/2025 pode levar
  várias execuções; rodar `pnpm coletar pncp.contratacoes --gravar` de novo adianta o processo;
- só aparece como **Falhou** quando nenhuma janela respondeu.

Ajustes opcionais na configuração da tarefa: `windowDays` (padrão 30; um valor menor deixa cada consulta mais
leve, mas aumenta o número de consultas), `maxRunMinutes` (padrão 60) e `recentDays` (padrão 45: com o
histórico atrasado mais de 90 dias, esses últimos dias são consultados antes; 0 desliga).

## 3. Gravar a primeira carga

```bash
$C pnpm -s coletar pncp.contratacoes --gravar
$C pnpm -s coletar pncp.contratos --gravar
$C pnpm -s coletar siconfi.rreo --gravar
$C pnpm -s coletar siconfi.rgf --gravar
$C pnpm -s coletar siconfi.dca --gravar
```

O que acontece:

- Cada registro vira um documento bruto versionado (`source_documents`), com o link da fonte.
- Licitações e contratos do PNCP alimentam `procurements`, `contracts` e `suppliers`.
- CPF de pessoa física é mascarado antes de gravar (`***.456.789-**`).
- Rodar de novo não duplica nada. Se o registro mudou na origem, ganha uma nova versão.

Conferência rápida:

```bash
docker compose -f docker-compose.prod.yml --env-file .env.production exec -T postgres \
  psql -U gravatai -d gravatai360 -c "SELECT modality, count(*) FROM procurements GROUP BY 1 ORDER BY 2 DESC;"
```

## 4. Ligar o agendamento

1. Em **/admin/agentes**, clique em **Ligar** em cada tarefa.
2. O worker passa a rodar sozinho nos intervalos padrão:
   - PNCP: a cada 6 horas, reconsultando os últimos 15 dias para captar retificações;
   - SICONFI: diário, exercício atual e anterior.
3. A tela mostra última execução, registros novos e atualizados, e o erro, se houver.
4. Falhas repetidas vão para a fila de análise (dead-letter), e a fonte fica "Degradada" em /status.
5. Cada tarefa roda uma vez por vez. Se uma execução manual (`pnpm coletar ... --gravar`) começar enquanto a
   agendada está em andamento (ou o contrário), a segunda é ignorada com o aviso "Já há uma execução desta
   tarefa em andamento". Uma execução que ficou presa como "em andamento" por mais de 6 horas (worker caiu) não
   bloqueia mais a tarefa.

### Tarefas do SICONFI

O seed cria todas as tarefas **desligadas**, de propósito: nada coleta em produção sem alguém ligar no painel. Para
as páginas de orçamento, impostos e indicadores ficarem completas, ligue as quatro em **/admin/agentes**:

| Tarefa                | Alimenta                                                            | Intervalo |
| --------------------- | ------------------------------------------------------------------- | --------- |
| `siconfi.rreo`        | /transparencia (receitas, despesas, execução orçamentária)          | diário    |
| `siconfi.rgf`         | /transparencia/servidores e /transparencia/dividas (limites da LRF) | diário    |
| `siconfi.comparativo` | /comparar-cidades                                                   | semanal   |
| `siconfi.dca`         | /impostos/iss, IPTU e ITBI, /indicadores                            | semanal   |

Rodar o seed de novo não liga nem desliga tarefa existente, e não sobrescreve configuração ajustada no painel:
ele só acrescenta chaves novas do modelo (por exemplo `cnpjsBase`).

## O que ainda não está nas páginas públicas

- Licitações, contratos, receitas e despesas aparecem nas páginas da Fase 4.
- O RREO do SICONFI fica guardado como linhas oficiais. A conversão em receitas e despesas por categoria é
  escrita na Fase 4, a partir das colunas reais vistas nesta primeira carga, sem presumir nomes de colunas.

## LicitaCon (TCE-RS): licitações de todos os órgãos de Gravataí

O Atende.Net não pode ser coletado (o robots.txt proíbe as chamadas de dados), então as licitações vêm também
do LicitaCon, os dados abertos do Tribunal de Contas do RS. Depois de atualizar (`git pull` e `up -d --build`,
que roda o seed e cria a tarefa `tcers.licitacon.licitacoes` desligada):

```bash
C="docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps -T worker"
$C pnpm -s coletar tcers.licitacon.licitacoes > simulacao-licitacon.json     # só consulta, não grava
$C pnpm -s coletar tcers.licitacon.licitacoes --gravar
```

- A simulação mostra quantas licitações vieram e as 5 primeiras, com o órgão no título.
- Se der erro, a mensagem diz o motivo: nenhum órgão de Gravataí no catálogo, ZIP sem a tabela LICITACAO
  (lista os arquivos) ou cabeçalho diferente (mostra só a primeira linha). **Envie a mensagem.**
- Licitações que já vieram do PNCP não são duplicadas: aparecem como `duplicate` no resumo.
- Depois de conferir, ligue a tarefa em **/admin/agentes** (padrão: uma vez por dia; o TCE-RS atualiza por
  semana).

### Contratos do LicitaCon

Depois das licitações (para os contratos já saírem ligados a elas):

```bash
$C pnpm -s coletar tcers.licitacon.contratos > simulacao-licitacon-contratos.json
$C pnpm -s coletar tcers.licitacon.contratos --gravar
```

Traz contratos, contratado (só nome e CNPJ; CPF mascarado) e aditivos. Endereço, telefone e e-mail das pessoas
não são guardados. Ligue a tarefa em **/admin/agentes** depois de conferir.

### Preços acima da referência (LicitaCon consolidado)

Depois das licitações (os itens de Gravataí precisam estar gravados; a primeira coleta das licitações após esta
versão grava os itens de todas elas):

```bash
$C pnpm coletar tcers.licitacon.licitacoes --gravar
$C pnpm coletar tcers.licitacon.precos > simulacao-licitacon-precos.json
$C pnpm coletar tcers.licitacon.precos --gravar
```

Lê ~460 MB dos consolidados (só `item.csv` e `licitacao.csv`, por leitura parcial) e leva alguns minutos. Os
itens acima da referência aparecem em `/licitacoes/precos` e com alerta vermelho em `/licitacoes`. Revise em
**/admin/licitacoes → Preços acima da referência** (dá para ocultar um alerta com uma nota pública). Ligue a
tarefa em **/admin/agentes** (padrão: semanal).
