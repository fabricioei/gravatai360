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
$C pnpm coletar pncp.contratacoes > simulacao-pncp.json
$C pnpm coletar siconfi.rreo > simulacao-siconfi.json
$C pnpm coletar siconfi.rgf > simulacao-rgf.json
$C pnpm coletar siconfi.dca > simulacao-dca.json
```

- O PNCP exige uma consulta por modalidade (13) e por janela de 30 dias, a partir de 01/01/2025, com 1 segundo
  entre chamadas. A primeira simulação leva alguns minutos.
- A saída mostra quantos registros vieram (`seen`) e os 5 primeiros (título e link).
- Se aparecer "Falhou", a mensagem diz o motivo (HTTP, formato inesperado, rede). **Envie o arquivo ou a
  mensagem.**

`pncp.contratos` depende dos CNPJs dos órgãos descobertos nas licitações. Por isso, a simulação dele só funciona
depois do passo 3.

## 3. Gravar a primeira carga

```bash
$C pnpm coletar pncp.contratacoes --gravar
$C pnpm coletar pncp.contratos --gravar
$C pnpm coletar siconfi.rreo --gravar
$C pnpm coletar siconfi.rgf --gravar
$C pnpm coletar siconfi.dca --gravar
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
$C pnpm coletar tcers.licitacon.licitacoes > simulacao-licitacon.json     # só consulta, não grava
$C pnpm coletar tcers.licitacon.licitacoes --gravar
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
$C pnpm coletar tcers.licitacon.contratos > simulacao-licitacon-contratos.json
$C pnpm coletar tcers.licitacon.contratos --gravar
```

Traz contratos, contratado (só nome e CNPJ; CPF mascarado) e aditivos. Endereço, telefone e e-mail das pessoas
não são guardados. Ligue a tarefa em **/admin/agentes** depois de conferir.
