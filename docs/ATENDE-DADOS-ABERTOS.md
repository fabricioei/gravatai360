# APIs de dados abertos do Atende.Net (Prefeitura)

Detalhes da fonte, regras de privacidade e o que fica de fora: `DATA_SOURCES.md`, seção "Atende.Net".

## Primeiro teste no VPS

Depois de atualizar (`git pull` e `up -d --build`, que roda o seed e cria as tarefas `atende.despesas` e
`atende.pessoal` desligadas), em `/opt/gravatai360`:

```bash
C="docker compose -f docker-compose.prod.yml -f docker-compose.vps.yml --env-file .env.production run --rm --no-deps -T worker"
$C pnpm -s coletar atende.despesas > simulacao-atende-despesas.json   # só consulta o ano atual, não grava
$C pnpm -s coletar atende.pessoal > simulacao-atende-pessoal.json     # só 2 páginas, não grava
```

- Se a simulação falhar com "não devolveu JSON" ou "formato", a API respondeu diferente da documentação (ou com
  uma página de verificação): **não gravar** e mandar o arquivo para ajuste do coletor.
- Se der certo: `$C pnpm -s coletar atende.despesas --gravar` (lê 2023 até hoje, um pedido a cada 10 s) e
  `$C pnpm -s coletar atende.pessoal --gravar` (todas as páginas; pode levar mais de uma hora, a 10 s por página).
- Conferir `/transparencia/pagamentos` e a seção "Quadro de pessoal" em `/folha`, e então ligar as tarefas no
  painel (`/admin`, coletas). A de despesas roda todo dia; a de pessoal, toda semana.
