# Agentes automatizados

Cada agente é uma fila BullMQ no worker (`apps/worker`). As tarefas de coleta são linhas de `collection_jobs`
(fonte, agente, intervalo, habilitada/pausada, configuração com `collector` e `cursor`), editáveis no painel.

| Agente         | Responsabilidade                                         | Frequência sugerida | Situação                       |
| -------------- | -------------------------------------------------------- | ------------------- | ------------------------------ |
| legislativo    | Projetos, leis, votações, atas, pautas, emendas, sessões | 30 min              | Fila pronta; coletor na Fase 3 |
| executivo      | Decretos, atos, nomeações, comunicados                   | 30 min              | Fila pronta                    |
| financeiro     | Receitas, despesas, pagamentos, orçamento, dívida        | 60 min              | Fila pronta                    |
| tributario     | Impostos, alíquotas, taxas, legislação tributária        | diário              | Fila pronta                    |
| licitacoes     | Editais, contratos, fornecedores, aditivos               | 60 min              | Fila pronta                    |
| obras          | Anúncios, contratos, prazos, execução                    | diário              | Fila pronta                    |
| comunicacao    | Canais institucionais públicos                           | semanal             | Fila pronta                    |
| editorial      | Resumos em linguagem simples (revisão humana)            | sob demanda         | Fase 6                         |
| verificador    | Fontes, datas, valores, cálculos, duplicidades           | sob demanda         | Fase 6                         |
| participacao   | Duplicidades em perguntas/propostas, apoio à moderação   | sob demanda         | Fase 5                         |
| infraestrutura | Banco, Redis, filas                                      | 5 min               | **Ativo**                      |

## Garantias

- **Idempotência/deduplicação:** `upsertSourceDocument` compara o hash canônico; sem mudança, nada é gravado.
- **Versionamento:** conteúdo alterado na origem cria nova versão e volta para "Em validação".
- **Retry:** 5 tentativas com backoff exponencial; depois, dead-letter queue.
- **Educação com as fontes:** intervalo mínimo por host, User-Agent identificado, timeout, circuit breaker
  (5 falhas → pausa de 5 min), limite por fila, intervalo mínimo de 60 s por tarefa.
- **Registro:** cada execução gera `collection_runs` (duração, criados, atualizados, ignorados, erro) e
  `agent_logs`; a fonte recebe `lastCheckedAt`, `lastSuccessAt`, `lastChangeAt` e situação.
- **Independência:** nenhum agente depende de computador pessoal ou de serviços como OpenBot. O OpenBot só
  **soma**: envia notas e sugestões pela API `/api/openbot/envios`, que caem numa fila de revisão humana
  (`/admin/openbot`, docs/OPENBOT-ATUALIZACOES.md). Se ele parar, o portal segue igual.

## Adicionar um coletor

1. Validar a fonte (DATA_SOURCES.md). 2. Implementar `Collector` em `packages/collectors/src/<fonte>.ts` e
   registrar em `registry.ts`, com testes sobre respostas reais gravadas. 3. Criar a tarefa em `collection_jobs`
   (painel na Fase 3) com `config.collector = "<key>"`.
