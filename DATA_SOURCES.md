# Fontes de dados

Estado em 02/12/2026: **nenhuma fonte foi validada ainda.** As fontes abaixo estão registradas no banco
(`public_sources`, situação "Não configurada") e não alimentam nenhuma página.

| Fonte                   | URL informada                      | Tipo esperado                   | Situação     |
| ----------------------- | ---------------------------------- | ------------------------------- | ------------ |
| Portal da Prefeitura    | https://gravatai.rs.gov.br/        | HTML / notícias                 | A investigar |
| Prefeitura (Atende.Net) | https://gravatai.atende.net/       | Transparência, Diário Oficial   | A investigar |
| Câmara (Atende.Net)     | https://camaragravatai.atende.net/ | Proposições, votações, sessões  | A investigar |
| PNCP                    | https://pncp.gov.br/               | API pública de contratações     | A investigar |
| TCE-RS                  | https://tcers.tc.br/               | Dados abertos                   | A investigar |
| IBGE                    | https://www.ibge.gov.br/           | APIs de localidades e agregados | A investigar |
| SICONFI                 | https://siconfi.tesouro.gov.br/    | API de demonstrativos fiscais   | A investigar |
| TSE                     | https://dadosabertos.tse.jus.br/   | Arquivos de dados abertos       | A investigar |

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
