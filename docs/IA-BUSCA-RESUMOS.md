# Busca por significado e resumos em linguagem simples

Os dois usam a mesma `OPENAI_API_KEY` do Gravi. Sem a chave, o site funciona igual: a busca fica só
textual e o painel de resumos não gera rascunhos.

## O que vai para a OpenAI

| Uso                | O que é enviado                                                                      | O que nunca é enviado                            |
| ------------------ | ------------------------------------------------------------------------------------ | ------------------------------------------------ |
| Índice da busca    | Texto de projetos de lei, leis, licitações, contratos e documentos oficiais públicos | Ideias, perguntas, problemas e dados de cidadãos |
| Pergunta na busca  | Só o texto digitado na busca (até 200 caracteres)                                    | Quem pesquisou, IP, sessão                       |
| Rascunho de resumo | O texto oficial do registro (campos coletados da fonte)                              | Qualquer dado pessoal além do que já é público   |

## Busca por significado

- O worker indexa de hora em hora o que é público e ainda não está no índice (ou mudou), até
  `SEMANTIC_INDEX_LIMIT` registros por vez (padrão 500), com o modelo `text-embedding-3-small` em 1024
  dimensões.
- A busca junta os resultados da busca textual com os da busca por significado (Reciprocal Rank Fusion). Se a
  API demorar mais de 3 segundos ou falhar, fica só a textual.
- `SEMANTIC_MAX_DISTANCE` (padrão 0.6) corta resultados distantes demais. Esse valor ainda não foi calibrado
  com os dados reais: depois da primeira indexação, teste algumas buscas e ajuste se vier coisa sem relação
  (diminua) ou se faltar resultado óbvio (aumente).
- Um registro despublicado some da busca na hora: a visibilidade é conferida na consulta, não no índice.

### Primeira indexação no VPS

```bash
C="docker compose -f docker-compose.prod.yml --env-file .env.production run --rm --no-deps -T worker"
$C pnpm indexar            # simulação: mostra quantos registros faltam, sem chamar a API
$C pnpm indexar --gravar   # indexa (até SEMANTIC_INDEX_LIMIT) e mostra a cobertura por tipo
```

A cobertura também aparece em **/admin/ia**.

## Resumos em linguagem simples

1. Em **/admin/resumos**, quem tem permissão de edição clica em "Gerar rascunhos" (até 5 por clique, dos
   registros públicos mais recentes sem resumo). Teto diário: `SUMMARY_DAILY_LIMIT` (padrão 100).
2. A IA escreve 2 a 4 frases a partir do texto oficial. O verificador confere que todo valor em R$ e todo
   número de 4 ou mais dígitos está no texto oficial; o que não passa fica marcado em vermelho.
3. A pessoa revisa, corrige se precisar e publica (permissão de publicação). Com problema marcado, o botão
   publicar recusa. Tudo fica na auditoria (`summary.generate`, `summary.save`, `summary.publish`,
   `summary.discard`, `summary.unpublish`).
4. O resumo aparece nas páginas de projeto de lei, licitação e contrato, com o aviso de que foi escrito com
   ajuda de IA e revisado pela equipe.
5. Se o texto oficial mudar (nova etapa, novo aditivo, valor corrigido), o resumo sai do ar sozinho até
   alguém gerar e revisar de novo.

## Variáveis

| Variável                  | Padrão                         | Para que serve                                   |
| ------------------------- | ------------------------------ | ------------------------------------------------ |
| `SEMANTIC_SEARCH_ENABLED` | ligado se houver chave         | `false` desliga a busca por significado          |
| `OPENAI_EMBEDDING_MODEL`  | `text-embedding-3-small`       | Modelo de embeddings (precisa aceitar 1024 dim.) |
| `SEMANTIC_MAX_DISTANCE`   | `0.6`                          | Corte de distância de cosseno                    |
| `SEMANTIC_INDEX_LIMIT`    | `500`                          | Máximo de registros indexados por execução       |
| `SUMMARIES_ENABLED`       | ligado se houver chave         | `false` desliga os rascunhos                     |
| `SUMMARY_MODEL`           | `OPENAI_MODEL` ou `gpt-5-mini` | Modelo dos rascunhos                             |
| `SUMMARY_DAILY_LIMIT`     | `100`                          | Rascunhos por dia                                |

Trocar o modelo de embeddings cria um índice novo do zero (o antigo fica sem uso). O custo de cada chamada
está na tabela de preços da OpenAI; o painel /admin/ia mostra tokens por período.
