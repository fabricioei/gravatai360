# Design do Gravataí360

Guia para qualquer pessoa ou agente que crie ou altere telas do portal. Vale junto com a skill
`design-sem-cara-de-ia` (mesmas regras, de forma genérica). Se este arquivo e a skill divergirem, **este arquivo vence**.

## Direção escolhida: "Luz sem excessos"

Padrão dos PRs #45 e #51, levado ao site todo nos PRs #64, #68, #71 e #74. Premium, claro e sóbrio; o povo
precisa entender e agir sem esforço.

- Fundo branco, separação por **fios finos** (`border-border`) e por espaço. Sem `mesh`, sem `glass`, sem
  sombras decorativas, sem cartões aninhados.
- **Um** bloco `bg-accent-soft` (ou `bg-muted`) por página, para o conteúdo mais importante.
- Ponto de destaque de cada página: a foto da cidade no `PageHeader` ou o número principal. O resto fica quieto.
- Tipografia: Geist; títulos com `display` / `display-2` / `section-title`; números com `figure`
  (algarismos tabulares) e, em blocos estreitos, `fit-box` + `fit-figure`.

## Peças a usar

| Precisa de                   | Use                                                                           | Evite                                                                 |
| ---------------------------- | ----------------------------------------------------------------------------- | --------------------------------------------------------------------- |
| Cabeçalho de página pública  | `PageHeader` (`components/page-header.tsx`)                                   | cabeçalho em cartão                                                   |
| Seção com título ao lado     | `PageSection` (`components/page-layout.tsx`)                                  | seção dentro de `Card`                                                |
| Lista com filtros e contagem | `ListLayout` + `ResultCount`                                                  | grade de cartões iguais                                               |
| Lista de registros           | `record-plain` / `row-plain`                                                  | `record-list` / `row-list` (só no /admin)                             |
| Números lado a lado          | `fact-row`                                                                    | `stat-row` em cartões                                                 |
| Tabela                       | `data-plain`                                                                  | `data-frame`                                                          |
| Filtros                      | `panel` com `pill`                                                            | filtros soltos em cartões                                             |
| Texto longo                  | `ProseLayout`                                                                 | colunas largas sem limite de medida                                   |
| Foto                         | `CityPhotoFigure` / `CityPicture` (Wikimedia Commons, licença livre, crédito) | banco de imagens genérico, ilustração sem o selo "Imagem ilustrativa" |

`text-gradient`, `mesh`, `glass`, `stat-row`, `data-frame` continuam no CSS por compatibilidade, mas **não
entram em telas novas**. O /admin e o /resgate-voluntario têm desenho próprio.

## Sinais de "feito por IA" que não entram em telas novas

- Gradiente roxo/azul/teal como enfeite, vidro fosco, brilho, sombra igual em tudo.
- Cartões iguais em grade, cartão dentro de cartão, ícone em quadradinho em cima de cada título.
- Palavra do título em outra cor (`titleAccent` existe no `PageHeader`; não usar em páginas novas sem pedido
  do Fabricio), rótulo em caixa alta acima de todo título, `label-mono` só para enfeitar, "→" em todo link,
  emojis em títulos.
- Numeração 01/02/03 quando o conteúdo não é sequência.
- Textos genéricos ("Descubra", "Solução completa"). Escreva como gente: "Ver quanto a cidade gastou com Saúde".
- Toda seção surgindo ao rolar, contador animado em todo número, hover animado em todo item.

## Texto

- Linguagem simples, sem jargão; o cidadão não sabe o que é "empenho" ou "RREO" sem explicação.
- Alertas neutros e com base: "acima da referência (+32% sobre a mediana do RS)", nunca "superfaturado".
- Botão diz o que acontece; erro diz o que houve e como resolver; lista vazia diz o que fazer.
- Nunca inventar número, prazo ou regra: todo dado mostra fonte e data.

## Movimento

- Só `transform`/`opacity`, por CSS (`.enter`, `.reveal`, `.press` em `globals.css`); `ease-out` forte,
  até 300 ms em interface. Um único momento de entrada por página.
- `prefers-reduced-motion` sempre respeitado; hover só com `(hover: hover) and (pointer: fine)`.

## Piso de qualidade

- Testar em 320, 390, 1440 e 1920 px. Grid sem colunas explícitas estoura em 320 px: usar `grid-cols-1`.
- Contraste AA (selo colorido sobre `bg-muted` reprova: usar `bg-surface`), foco visível, alvos de 44 px.
- E2E com axe precisa passar. CSP com nonce (`src/proxy.ts`): nada de script inline, fonte ou script externo.
- Dados ruins: nome longo, valor enorme, lista vazia, campo ausente.
- Antes de entregar, print no celular e no computador; conferir a lista acima e dizer o que foi verificado.
