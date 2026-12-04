# Status — 03/12/2026 (Fase 7: produção, código quase todo pronto)

## Resumos de /admin/resumos pelo OpenBot (04/12/2026)

- `SUMMARY_PROVIDER=openbot` faz o OpenBot escrever os rascunhos (resumo e "o que muda para você") pelo
  webhook do Gravi, formato `g360.resumo/v1` (docs/RESUMOS-OPENBOT.md). URL/token próprios opcionais
  (`OPENBOT_SUMMARY_URL/TOKEN`); vazios usam os do Gravi.
- Mesmo verificador, mesma revisão humana e mesmo limite diário. Se o OpenBot cair, a OpenAI escreve de
  reserva (motivo registrado em `ai_queries`). Sem a variável, tudo segue pela OpenAI, como antes.
- `/admin/resumos` e `/admin/configuracoes` mostram quem está escrevendo.
- **Testado:** unidades em `packages/ai` e `apps/web/test/summaries.test.ts`; lint e typecheck.
  **Não testado:** chamada ao OpenBot real.
- **Fica com você:** configurar o agente no OpenBot com o prompt do documento e ligar no `.env` do VPS.

## Folha de pagamento: quanto custa a máquina pública (03/12/2026)

Feito:

- Página `/folha`: custo mensal médio com pessoal da Prefeitura + Câmara (RGF Anexo 01, 12 meses ÷ 12), divisão
  ativos/aposentados/encargos, % da receita e limite da LRF; valores mensais por cargo fixados em lei/decreto
  (prefeito, vice, secretários, vereadores, CC 1–10, professor 20 h I-M a V-M) com link para cada norma; comparação
  "x vezes o vencimento inicial do professor"; faixas completas; o que ainda não aparece e por quê.
- Inicial: seção "Quanto custa a máquina pública" (custo mensal + quatro cargos) e link em Dinheiro público/menu.
- Coletor `siconfi.rgf` busca também a Câmara (`co_poder=L`, documentos `rgf-camara:`).

Testado: unitários (shared, coletores); E2E transparência (desktop e 320 px, axe sem violações) e inicial/participação/indicadores.
Telas conferidas com os valores reais do RGF 2025 (Prefeitura R$ 56,3 mi/mês, Câmara R$ 1,81 mi/mês).

Pendente no VPS: rodar `pnpm coletar siconfi.rgf` (gravar) para trazer os relatórios da Câmara; sem isso a página
mostra só a Prefeitura e não soma. Quantidade por cargo e médias pagas dependem de LAI ou arquivo oficial.

## OpenBot atualizando o portal (03/12/2026)

- **Entrada do OpenBot** `POST /api/openbot/envios` (contrato `g360.openbot/v1`, docs/OPENBOT-ATUALIZACOES.md),
  com token próprio `OPENBOT_INBOX_TOKEN` (separado do Gravi), limite de 30 chamadas/min por IP, 200 itens/24 h e
  fila de até 300 pendentes. `GET` confere token e fila.
- **Verificador na entrada:** recusa item sem fonte https, de site bloqueado (`sobvigia.com.br` + `OPENBOT_BLOCKED_HOSTS`),
  "oficial" fora de domínio público, número/valor/porcentagem que não está nos trechos da fonte, texto que copia
  10+ palavras da fonte, data futura ou nota com mais de um ano.
- **Revisão humana** em `/admin/openbot`: notas (editar, publicar, recusar, retirar do site) e sugestões de
  atualização (marcar tratada ou recusar). O verificador roda de novo com o texto editado. Tudo auditado.
- **No site:** filtro "Acontece em Gravataí" na central `/noticias` (e no início), com "Fonte: veículo" e o aviso
  de texto com apoio de IA revisado pela equipe.
- Prompt pronto dos agentes `prefeitura`, `camara`, `leis`, `licitacoes`, `cidade` no documento.
- **Testado aqui:** unidades do verificador e do lote; banco (receber, atualizar, duplicar, publicar, retirar,
  tratar) num Postgres local com as tabelas envolvidas; lint, typecheck e build. **E2E** (API + painel + página +
  axe) escrito para o CI.
- **Fica com você:** gerar o token no VPS e configurar os agentes no OpenBot.

## Fase 7 — e-mail: confirmação de cadastro e "esqueci minha senha" (03/12/2026)

- **Esqueci minha senha** (`/entrar/esqueci` → link por e-mail → `/entrar/nova-senha`): link de uso único que
  vale 1 hora; ao trocar, todas as sessões da conta caem. A resposta é a mesma com ou sem conta (não revela quem
  está cadastrado). Limite de 3 pedidos a cada 5 minutos por IP. Registrado em segurança.
- **Confirmação de e-mail no cadastro**: obrigatória quando o SMTP estiver configurado. Quem se cadastra vê
  "Confira seu e-mail"; quem tenta entrar sem confirmar recebe o link de novo. O link vale 24 horas e já entra na
  conta. `EMAIL_VERIFICATION=off` desliga (não recomendado).
- Sem SMTP em produção, o link "Esqueci minha senha" não aparece e a página explica que o envio está desligado.
- Novas variáveis `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM` no Compose de produção;
  `/admin/configuracoes` mostra se está configurado e `/admin/lancamento` passa a exigir o SMTP.
- **Atenção ao ligar o SMTP:** contas criadas antes (inclusive a sua) ainda não têm e-mail confirmado; no
  próximo login chega o link de confirmação.
- **Testado:** unidades da escolha do modo de envio; E2E nos 5 tamanhos de tela com os e-mails gravados em pasta
  (pedido sem conta não gera e-mail, link funciona uma vez, senha antiga deixa de valer, nova entra, axe).
  **Não testado:** envio por um provedor SMTP real.
- **Fica com você:** escolher o provedor de e-mail transacional, criar a conta, preencher `SMTP_*` no
  `.env.production` e configurar SPF e DKIM do domínio.

## Fase 7 — direitos do titular, prazos de guarda e "pronto para lançar?" (03/12/2026)

- **Seus dados** (`/perfil/dados`): a pessoa baixa um JSON com tudo o que guardamos sobre ela (conta, preferências,
  acompanhamentos, avisos, ideias, perguntas, problemas do bairro, comentários, apoios, votos, perguntas ao Gravi).
  Senha, tokens e segredo do MFA ficam fora. Rota `GET /api/conta/exportar`.
- **Excluir minha conta** (mesma página): pede a senha (ou login nos últimos 15 minutos para quem entra com
  Google/Apple) e a palavra EXCLUIR; 5 senhas erradas por hora bloqueiam. Exclusão = anonimização numa transação:
  apaga nome, e-mail, bairro, formas de entrar, sessões, papéis, acompanhamentos, avisos, apoios, votos, perguntas ao
  Gravi, comentários e tudo o que nunca foi publicado (fotos incluídas). Ideias, perguntas e problemas já publicados
  ficam no ar como "Conta excluída". O último superadministrador não consegue se excluir. Fica na auditoria.
- **Prazos de guarda** automáticos no agente de infraestrutura: Gravi 90 dias, registros de segurança 180 dias,
  avisos lidos 180 dias, sessões e códigos vencidos na hora. Publicados em `/privacidade`.
- **IP da sessão em hash**: o Better Auth gravava o IP da sessão em claro; agora grava só o hash, como o resto.
- **Pronto para lançar?** (`/admin/lancamento` e `pnpm verificar-lancamento` no container `migrate`): confere
  dados de demonstração, superadministrador com MFA, equipe com MFA, representantes publicados, dados
  legislativos, coleta financeira e de licitações, segredo de login, HTTPS, modo produção, fotos no S3 e (na
  página) backup diário, cópia fora do VPS e teste de restauração. Só lê; o comando sai com erro se algo bloqueia.
- **Testado:** unidades contra Postgres real (exportação sem segredos, exclusão com o que some e o que fica,
  repetição sem erro, último superadmin, prazos de guarda, verificação de lançamento); E2E nos 5 tamanhos de tela
  (baixar, confirmação errada, senha errada, exclusão, perfil pede login, senha antiga não entra, axe, sem rolagem
  horizontal) e `/admin/lancamento` no painel.
- **Limite conhecido:** em outro aparelho já logado, o cache de sessão do navegador pode durar até 5 minutos depois
  da exclusão; no banco a sessão já não existe.
- **Fica com você:** rodar `pnpm verificar-lancamento` no VPS depois do deploy e resolver o que ele apontar.

## Prefeito, vereadores e contratações (03/12/2026)

- **Resultado da eleição** nas páginas do prefeito, dos vereadores e no perfil: votos, situação e bens
  declarados (só total e quantidade), do TSE. Entram por download manual + `pnpm tse:candidatos`
  (`--votos`, `--bens`) + `/admin/importacao` + revisão ([docs/VALIDACAO-VPS-FASE2.md](docs/VALIDACAO-VPS-FASE2.md)).
- **Contratações no mandato**: `/prefeito` mostra contratos (quantidade e valor) e licitações dos órgãos do
  município, exceto a Câmara, desde o início do mandato do prefeito; `/vereadores` mostra o mesmo para a Câmara
  desde o mandato mais antigo em exercício. O vínculo é só órgão + período; o texto diz que o total é do órgão
  e não indica responsabilidade individual. Some quando não há dado.
- `/contratos` e `/licitacoes` ganharam o filtro **Órgão** (Prefeitura e demais órgãos × Câmara) e o recorte
  `desde=AAAA-MM-DD`, usado pelos links das duas páginas. Critério de órgão igual ao do Gravi
  (`packages/database/src/procurement-filter.ts`).
- **PNCP**: tamanho de página dentro do limite oficial, espera de 90 s por página, novas tentativas e retomada
  por janela quando a API está lenta ([docs/VALIDACAO-VPS-FASE3.md](docs/VALIDACAO-VPS-FASE3.md)).
- **Foto oficial** dos eleitos: `pnpm tse:fotos <pasta> --fonte <url>` liga as fotos de candidatura do TSE aos
  perfis pelo número do candidato, regrava em WebP sem metadados no MinIO e manda o perfil publicado de volta
  para revisão. Servidas em `/api/fotos/representantes/…`. Passo a passo em
  [docs/VALIDACAO-VPS-FASE2.md](docs/VALIDACAO-VPS-FASE2.md).
- **Apresentação** do representante: editada em `/admin/representantes/<id>` com fonte obrigatória; o perfil
  publicado volta para revisão. Fonte da Wikipédia aparece como "Fonte: Wikipédia (não oficial)".
- **Não conferido com dado real:** colunas dos arquivos de votos e bens e nomes dos arquivos de foto do TSE.
  **Testado:** unidades e E2E com dados fictícios.

## Receitas, gastos, dívida e pessoal (03/12/2026)

- **Receitas** (`/transparencia/receitas`): previsto no ano, arrecadado até o bimestre e o percentual informado
  pela Prefeitura, por categoria, ao lado do mesmo período do ano anterior. Fonte: RREO Anexo 01 no SICONFI.
- **Gastos públicos** (`/transparencia/despesas`): áreas de governo (saúde, educação…) ordenadas pelo valor
  executado (liquidado, empenhado ou dotação, o que a fonte publicar), com subáreas e todas as colunas.
  Fonte: RREO Anexo 02, que o coletor `siconfi.rreo` passa a buscar.
- Execução orçamentária ganhou a escolha do anexo (01 ou 02) e o CSV de cada um.
- **Conferido:** nomes de colunas e códigos de conta na resposta real do SICONFI para Gravataí (2025, 6º
  bimestre). **Testado:** unidades com o formato real, E2E com dados fictícios (5 telas, acessibilidade, sem
  rolagem horizontal). **No VPS:** rodar a coleta `siconfi.rreo` para trazer o Anexo 02.
- **Dívida municipal** (`/transparencia/dividas`): dívida consolidada líquida, percentual sobre a receita e limites
  de alerta e do Senado, todos da fonte, com a composição e a evolução por ano. Fonte: RGF Anexo 02.
- **Servidores** (`/transparencia/servidores`): despesa bruta e líquida com pessoal nos últimos 12 meses, ativos e
  aposentados, receita e linhas de limite da LRF como publicadas. Só totais. Fonte: RGF Anexo 01.
- Novo coletor `siconfi.rgf` (quadrimestral, Poder Executivo). A tarefa nasce pelo seed; ligue no painel e rode
  a coleta no VPS.
- **Comparar cidades** (`/comparar-cidades`): Gravataí, Cachoeirinha, Canoas, Portão, Novo Hamburgo, São Leopoldo e
  Viamão no fechamento do ano anterior: receita, impostos, saúde e educação por habitante (valor da fonte ÷
  população do SICONFI, única conta nossa) e dívida líquida sobre a receita. Novo coletor `siconfi.comparativo`
  (semanal). Códigos IBGE das 7 cidades conferidos na API de localidades do IBGE (resolve a pendência do código
  de Gravataí).
- **ISS** (`/impostos/iss`): arrecadação por ano (receita bruta e deduções como publicadas) da Declaração de Contas
  Anuais, Anexo I-C. Novo coletor `siconfi.dca` (5 últimos anos, semanal). O RREO não separa o ISS; a conta foi
  conferida na DCA real de Gravataí (2024: R$ 95.082.587,87 brutos). **Alíquotas:** dependem do Código Tributário
  Municipal, ainda não conferido; a página diz isso em vez de mostrar números.
- **Indicadores** (`/indicadores`): série anual com população, receita, receita por habitante (cálculo rotulado),
  impostos, ISS, IPTU, ITBI, saúde, educação e dívida/RCL, com as fontes de cada ano. Valores nominais.
- **No VPS:** `pnpm coletar siconfi.dca --gravar`; para a série de receita/saúde/educação com mais anos, ponha
  `"exercicios": [2021, 2022, 2023, 2024, 2025]` na configuração da tarefa `siconfi.rreo`.
- Não restam páginas "em breve" no site público.

## Painel: módulos restantes (03/12/2026)

- **Backup** (`/admin/backup`): última execução e último sucesso (arquivos, tamanhos, cópia externa, teste de
  restauração), alerta se passar de 26 h sem sucesso. Novo volume `backupstatus` no Compose.
- **Configurações** (`/admin/configuracoes`): o que está ligado no servidor (login social, Gravi, busca, resumos,
  armazenamento, backup). Segredos só como "Configurado"/"Não configurado"; mudança continua no `.env.production`.
- **Notificações** (`/admin/notificacoes`): números agregados dos avisos no site e do que as pessoas acompanham,
  sem identificar ninguém. E-mail, push e WhatsApp seguem desligados (dependem de credenciais e autorização).
- **Documentos** (`/admin/documentos`): documentos brutos coletados, por fonte, com versões e link da origem.
- **Licitações e contratos** (`/admin/licitacoes`): confirmar, tirar do ar para revisar ou arquivar, com auditoria.
- O item "Notícias" saiu do menu do painel: a Central de atualizações é montada sozinha a partir do que já foi
  publicado e não tem conteúdo próprio para editar.
- **Testado:** script de backup contra Postgres e S3 falso (status gravado, falha preserva o último sucesso, sem
  segredo no arquivo), leitura do status (unidade), E2E do painel (todas as páginas, acessibilidade, licitação
  tirada do ar e publicada de novo com auditoria). Compose validado com `docker compose config`.

## Política, legislação e central de atualizações (03/12/2026)

- **Legislação** (`/legislacao`): leis e decretos com ementa, datas, situação de vigência (só pelas datas da
  publicação; sem data de vigência mostra "Vigência não informada"), projeto de origem e link do texto oficial.
  Busca por ementa ou número, filtro por ano e espécie.
- **Política** (`/politica`): prefeito e vice, quantidades publicadas, projetos atualizados, últimas votações e
  leis recentes, cada bloco com estado vazio honesto.
- **Central de atualizações** (`/noticias`): linha do tempo montada só com registros já publicados (leis,
  decretos, projetos apresentados, votações, licitações, contratos e relatórios do SICONFI), com data do ato e
  fonte. Sem texto de IA e sem reprodução de imprensa.
- Importação manual aceita `laws` e `decrees` (ver `docs/IMPORTACAO.md`); revisão em **Painel → Leis e
  decretos**, com auditoria.
- **Testado:** unidades (vigência, validação), importação no Postgres (criação, idempotência, volta à revisão,
  projeto inexistente), E2E com dados fictícios nas 5 telas com acessibilidade e fluxo do editor publicando um
  decreto.
- **Coletor de leis e decretos (03/12/2026):** `cespro.legislacao` lê o Portal de Legislação oficial do Município
  (CESPRO, ligado no site da Prefeitura): 6.573 leis, 16 leis complementares, 26 emendas à Lei Orgânica e 27.467
  decretos, com a situação publicada pela fonte (em vigor, revogada, vigência esgotada, sem efeito,
  inconstitucional) e o motivo. `/legislacao` ganhou filtro por situação, data da lei e do decreto e a nota da
  revogação; decretos entraram na busca. Detalhes em DATA_SOURCES.md. **Pendente no VPS:** rodar a migração, o
  seed e `pnpm coletar cespro.legislacao --gravar` (primeira coleta completa, perto de 1 hora) e ligar a tarefa no painel.
  Ligação lei → projeto de origem continua manual (a fonte não informa o projeto).

## Fase 7 — backups fora do VPS (03/12/2026)

- **Cópia fora do VPS:** depois do backup diário, banco e fotos (já criptografados) vão para um bucket
  compatível com S3 de outro provedor (`OFFSITE_S3_*`), com conferência de tamanho. Desligado enquanto as
  variáveis estiverem vazias.
- **Fotos no backup:** o volume do MinIO entra no backup diário (`gravatai360-fotos-*.tar.enc`) e tem script
  de restauração em pasta vazia.
- **Aviso de falha:** `BACKUP_HEARTBEAT_URL` (formato healthchecks.io: sucesso na URL, falha em `/fail`).
- **Teste de restauração mensal automático** em banco temporário, apagado ao final.
- `docker compose ... run --rm backup --now` testa toda a configuração na hora.
- **Testado (local e no CI):** backup, envio a um S3 simulado que confere a assinatura (moto), recusa com chave
  errada, aviso de sucesso e de falha, restauração do banco e das fotos, recusa de restaurar sobre produção,
  segredo fora dos logs. No CI o envio roda também dentro da imagem do Postgres usada no VPS.
- **Não testado:** envio a um provedor real (precisa do bucket e da chave). **Fica com você:** escolher o
  provedor, criar o bucket com regra de retenção e a chave sem permissão de apagar, e cadastrar o monitor.

## Fase 7 — produção, parte do código (03/12/2026)

- **CSP com nonce por requisição** (`apps/web/src/proxy.ts`): scripts só rodam com o nonce da resposta e
  `'strict-dynamic'`, sem `'unsafe-inline'`. Todas as páginas passam a ser renderizadas por requisição (exigência
  do nonce). Estilos seguem com `'unsafe-inline'` (não executam código).
- **Limite de tentativas de login no Redis** (`REDIS_URL`): vale entre reinícios e entre instâncias. Se o Redis
  cair, volta ao contador em memória em vez de travar o login.
- **Rotação de logs** do Docker em todos os serviços do Compose de produção (5 arquivos de 10 MB).
- **SEO:** o layout declarava canonical "/" para todas as páginas (todas apontavam para a inicial). Agora só a
  inicial declara.
- **Lighthouse (celular, servidor local com dados de teste):** desempenho 91 a 98, acessibilidade 100, boas
  práticas 100 em `/`, `/contratos`, `/busca`, `/projetos-de-lei` e `/impostos/simulador`. No VPS os números
  dependem da máquina e da rede; vale repetir depois do deploy.
- **Testado:** suíte E2E completa com a CSP nova (nenhuma violação no console nas páginas principais), testes do
  limite de login contra Redis real (bloqueio, janela, instâncias compartilhando contagem, Redis fora do ar).
- **Fica com você (não dá para fazer daqui):** staging e deploy no VPS, DNS, HTTPS, monitoramento externo de
  `/api/health`, bucket para a cópia dos backups fora do VPS, revisão jurídica de privacidade e termos, teste de intrusão.

## Fontes de licitações (02/12/2026)

- Atende.Net (Prefeitura e Câmara): **não é coletado**. A sondagem com navegador mostrou que os dados vêm de
  chamadas que o robots.txt proíbe. Fica só como link para o portal do órgão.
- Licitações: PNCP (já existia) e **LicitaCon do TCE-RS** (novo coletor `tcers.licitacon.licitacoes`), sem
  duplicar o que já veio do PNCP. Testado com arquivos simulados no formato do leiaute oficial; a primeira
  coleta real é no VPS (docs/VALIDACAO-VPS-FASE3.md).
- Contratos do LicitaCon: coletor `tcers.licitacon.contratos` com as colunas reais conferidas no VPS
  (contrato, contratado e aditivos), sem duplicar o PNCP. A página do contrato mostra os aditivos.
- **Preços acima da referência** (03/12/2026): itens das licitações (`item.csv` do LicitaCon) e novo coletor
  `tcers.licitacon.precos` (mediana do mesmo item em outros órgãos do RS, consolidado do TCE-RS). Alerta
  vermelho em `/licitacoes`, lista em `/licitacoes/precos` com metodologia, compras usadas na comparação em cada
  licitação e revisão humana em `/admin/licitacoes`. Falta rodar no VPS (docs/VALIDACAO-VPS-FASE3.md).

## Fase 6 — parte final (03/12/2026)

- **Busca por significado**: embeddings da OpenAI (`text-embedding-3-small`, 1024 dimensões, pgvector com
  HNSW) misturados à busca textual. Só dados oficiais públicos são indexados. Sem chave, ou se a API falhar,
  fica só a busca textual. O Gravi usa a mesma busca. Worker indexa de hora em hora; comando `pnpm indexar`.
- **Resumos em linguagem simples** com revisão humana em `/admin/resumos`: a IA rascunha a partir do texto
  oficial, o verificador barra número que não está na fonte, uma pessoa publica. Aparecem nas páginas de
  projeto de lei, licitação e contrato e saem do ar sozinhos se a fonte mudar.
- **Painel de uso da IA** em `/admin/ia`: chamadas por situação, tokens e tempo médio (24 h, 7 e 30 dias),
  cobertura do índice e fila de resumos. As perguntas das pessoas não aparecem.
- Detalhes e comandos do VPS: [docs/IA-BUSCA-RESUMOS.md](docs/IA-BUSCA-RESUMOS.md).
- **Testado:** unitários com API falsa (embeddings, rascunho, verificador), banco real de teste (indexação,
  reindexação quando o texto muda, visibilidade, município, corte de distância, resumo que sai do ar quando
  a fonte muda) e E2E do fluxo completo no painel com uma OpenAI falsa.
- **Não testado:** API real da OpenAI e a calibragem de `SEMANTIC_MAX_DISTANCE` com os dados reais.

## Fase 6 — concluído no código

- **Busca do site** (`/busca`) com resultados reais: representantes, projetos de lei, leis, licitações,
  contratos, fornecedores, ideias, perguntas, problemas do bairro e documentos. Busca textual do Postgres
  em português (sem acento) com reserva por trecho do texto. Diz "Nada encontrado" quando não acha.
- **Gravi** (`/ia`), só com login, respondendo pelo **OpenBot** por webhook (`g360.gravi/v1`), com o
  Claude pela API como alternativa. O site busca os dados, o agente escreve, e o **agente verificador**
  (determinístico) confere que toda fonte veio dos dados e que todo valor em R$ e número de 4+ dígitos
  aparece neles. Resposta que não passa não é mostrada.
- Sem dados encontrados, responde "Não encontrei" sem chamar o agente.
- O portal não depende do agente: fora do ar, lento ou fora do formato, a pessoa vê um aviso e a busca.
- Limites por pessoa (10/24 h) e total (200/24 h), configuráveis.
- Registro em `ai_queries` (pergunta, situação, fontes, problemas, duração, tokens), apagado após 90 dias
  pelo worker.
- Contrato do webhook e prompt pronto para o OpenBot em [docs/GRAVI-OPENBOT.md](docs/GRAVI-OPENBOT.md).

## Fase 6 — testado neste ambiente

- Unitários de `packages/ai` (12): verificador, webhook (envio, formato inválido) e fluxo com Claude contra
  uma API falsa (resposta conferida e valor inventado barrado).
- E2E `gravi.spec.ts` em 5 aparelhos com um OpenBot falso: busca, resposta com fonte, pergunta sem dados,
  número inventado barrado, agente fora do ar, limite diário, exigência de login e acessibilidade (axe).
- Suíte E2E completa: 187 passaram, 18 pulados (testes só de celular/desktop). Lint, typecheck e formatação ok.
- **Não testado:** chamada ao OpenBot real (falta URL e token) e à API da Anthropic real.

## Fase 6 — ainda não feito / depende de configuração

- URL do webhook do OpenBot e token no `.env` do VPS.
- Busca semântica, resumos e painel de uso: feitos na parte final (acima).

## Fase 5 — concluído no código

- **Minha Voz** (`/minha-voz`, `/minha-voz/[protocolo]`):
  - pergunta pública ou privada a representante publicado, com protocolo interno;
  - apoios, linha do tempo e respostas publicadas.
- **Ideias** (`/ideias`, `/ideias/nova`, `/ideias/[id]`): envio, filtros, apoios e etapas.
- **Consultas públicas** (`/consultas`): uma opinião por conta, que pode ser trocada até o encerramento,
  e resultado parcial com aviso de que a consulta é consultiva. Criação em `/admin/consultas`.
- **Meu bairro** (`/meu-bairro`), a pedido do Fabricio:
  - registro de problema com foto, regravada sem EXIF e sem GPS;
  - localização aproximada (cerca de 100 m) e ponto de referência;
  - checagem de duplicidade (mesmo tipo, até 150 m, 90 dias);
  - apoios e comentários moderados;
  - andamento (encaminhado, recebido, resolvido, duplicado).
- **Avisos no site** (`/notificacoes`) para o autor e os apoiadores a cada etapa.
- **Moderação** (`/admin/moderacao`):
  - fila única com sinais automáticos;
  - aprovar e recusar, com motivo obrigatório para recusar;
  - entrega e resposta das perguntas;
  - etapas das ideias e andamento dos problemas;
  - tudo auditado.
- Regras e fluxo descritos em [docs/PARTICIPACAO.md](docs/PARTICIPACAO.md).

## Fase 5 — testado neste ambiente

- 96 testes unitários e de integração (antes 88), cobrindo os sinais de moderação, o protocolo, o
  arredondamento da localização, a área da cidade e a distância.
- E2E: 172 aprovados e 18 ignorados por decisão (fluxos administrativos só em telas de 640 px ou
  mais). Os testes cobrem:
  - pergunta e ideia, com moderação, entrega, resposta, avisos e auditoria;
  - nada visível antes da moderação;
  - só o primeiro nome do autor em público;
  - consulta com troca de opinião;
  - formulários que mantêm o texto quando há erro;
  - foto servida em WebP sem EXIF;
  - localização gravada arredondada;
  - foto e página bloqueadas antes da moderação;
  - aviso de duplicidade, apoio e comentário pendente;
  - axe WCAG 2.2 AA e ausência de rolagem lateral nos 5 aparelhos.

## Fase 5 — depende de configuração ou dados externos

- No VPS, as fotos vão para o MinIO. É preciso definir `S3_ACCESS_KEY` e `S3_SECRET_KEY` e incluir o
  volume `miniodata` no backup.
- Mapa e lista por bairro esperam os limites oficiais dos bairros.
- Evolução "Meu Bairro, Minha Voz" (dez/2026): ver [docs/MEU-BAIRRO.md](docs/MEU-BAIRRO.md).
- E-mail, Web Push e WhatsApp esperam credenciais e autorização.
- Perguntas só abrem quando houver representantes publicados (importação TSE/Câmara da Fase 2).

---

# Fase 4 (02/12/2026)

## Fase 4 — concluído no código

- **Licitações** (`/licitacoes`, `/licitacoes/[id]`):
  - busca e filtros por modalidade e ano, com totais estimado e homologado;
  - página com valores, órgão, situação, amparo legal, contratos ligados e link da fonte.
- **Contratos e fornecedores** (`/contratos`, `/contratos/[id]`, `/fornecedores/[id]`):
  - filtros por ano e "só vigentes";
  - valor inicial, global e acumulado, vigência e licitação de origem;
  - fornecedor pessoa física sem CPF completo.
- **Indicadores de atenção** com o critério escrito ao lado e o aviso de que não são prova de irregularidade:
  - contratação direta;
  - homologado acima do estimado;
  - valor global mais de 25% acima do inicial (Lei 14.133, art. 125);
  - vigência encerrada.
- **Execução orçamentária** (`/transparencia/execucao-orcamentaria`):
  - RREO do SICONFI por bimestre, linha a linha, como publicado;
  - download em CSV;
  - aviso de retificações.
- **Impostos**:
  - `/impostos/iptu` (alíquotas, planta de valores e base legal);
  - `/impostos/simulador` (cada etapa do cálculo, comparação com o ano anterior, premissas e limitações);
  - `/admin/impostos` (cadastro de regra validado, revisão e publicação com auditoria); formato em
    [docs/IMPOSTOS.md](docs/IMPOSTOS.md).
  - Sem regra publicada, o simulador explica que não estima.
- **Obras** (`/obras`): contratos de obras e engenharia pela categoria do PNCP.
- Páginas centrais `/transparencia` e `/impostos` e sitemap com licitações e contratos.

## Fase 4 — testado neste ambiente

- 88 testes unitários/integração (antes 80):
  - indicadores de atenção;
  - motor do IPTU (faixa inteira, progressiva, mínimo, desconto, terreno vazio, entradas inválidas);
  - organização e CSV do RREO.
- E2E: 147 aprovados e 12 ignorados por decisão (fluxos administrativos só em telas ≥ 640 px), com dados
  fictícios só no banco de testes. Cobrem:
  - filtros;
  - páginas de detalhe;
  - CPF oculto;
  - indicadores;
  - RREO e CSV;
  - simulador com valores conferidos à mão;
  - cadastro e publicação de regra com auditoria;
  - obras;
  - axe WCAG 2.2 AA e rolagem horizontal.
- Correção: a contagem de votos de um projeto agora sai sempre na mesma ordem (antes dependia da ordem do
  banco).

## Fase 4 — depende de dados externos

- Licitações, contratos, obras e RREO aparecem depois da primeira coleta no VPS
  ([docs/VALIDACAO-VPS-FASE3.md](docs/VALIDACAO-VPS-FASE3.md)).
- IPTU: precisa da lei vigente de Gravataí (planta de valores e alíquotas) montada no formato e revisada.
- Receitas e despesas por categoria: escritas a partir das colunas reais do RREO depois da primeira coleta.
- ISS, servidores, dívida e mapa de obras: falta fonte validada.

---

# Fase 3 (02/12/2026)

## Fase 3 — concluído no código

- Coletores do PNCP (licitações e contratos de Gravataí) e do SICONFI (RREO por bimestre).
  - Escritos a partir da documentação oficial; nenhum endpoint presumido (ver DATA_SOURCES.md).
- Gravação idempotente com versões: documento bruto, depois tabelas de licitações, contratos e fornecedores.
  - CPF de pessoa física é mascarado antes de gravar.
  - Contrato sem valor ou com valor negativo é recusado e registrado como aviso na execução.
- Tarefas agendadas no worker, criadas desligadas pelo seed:
  - PNCP a cada 6 h, com reconsulta dos últimos 15 dias;
  - SICONFI diário.
- `/admin/agentes`: ligar/desligar e pausar/retomar, com auditoria, e erro da última execução.
- `pnpm coletar <coletor> [--gravar]` para a coleta de teste no VPS.
- Limites de autenticação ajustáveis por variável (`AUTH_TOTP_MAX_PER_MIN`, `AUTH_RATE_MAX_PER_MIN`), com
  padrões de produção mantidos.

## Fase 3 — testado neste ambiente

- 80 testes unitários/integração (antes 59):
  - paginação e HTTP 204 do PNCP;
  - descarte de outro município;
  - máscara de CPF;
  - janelas de datas e cursor com sobreposição;
  - paginação ORDS e recusa de formato inesperado do SICONFI;
  - projeção contra banco real (criar, repetir sem gravar, versionar, ligar contrato à licitação e ao
    fornecedor);
  - execução completa no worker (simulação sem gravar, idempotência, falha marcando a fonte como degradada).
- E2E: 106 aprovados e 9 ignorados por decisão. Inclui ligar e desligar uma tarefa no painel, com auditoria.

## Fase 3 — depende do VPS (rede)

- Primeira coleta real: [docs/VALIDACAO-VPS-FASE3.md](docs/VALIDACAO-VPS-FASE3.md).
- Pendente da Fase 2: sonda e eleitos do TSE ([docs/VALIDACAO-VPS-FASE2.md](docs/VALIDACAO-VPS-FASE2.md)).

---

# Fase 2 (02/12/2026)

## Fase 2 — concluído no código

- Páginas públicas `/prefeito`, `/vereadores` (busca e filtro por partido), `/representantes/[slug]` (mandatos,
  canais com data de verificação e fonte, presença, votos com filtros por voto e assunto, autoria) e
  `/projetos-de-lei` + `/projetos-de-lei/[id]` (busca, filtros, votação nominal por turno, autoria, documentos).
  Sem dados publicados, cada página mostra um estado vazio que explica o motivo.
- Acompanhar representantes e projetos (cidadão logado), com lista em `/perfil`. Avisos chegam na Fase 5.
- Importação manual auditável (`/admin/importacao`, formato `g360.legislativo/v1`, ver
  [docs/IMPORTACAO.md](docs/IMPORTACAO.md)): simulação obrigatória, idempotente, tudo-ou-nada, fonte https em cada
  item, arquivo guardado com hash, nada publicado automaticamente, alteração em item publicado volta para revisão.
- Painel `/admin/representantes` (revisão com fontes, publicar/devolver/arquivar, remover contato, marcar fora do
  exercício, histórico) e `/admin/projetos`. Todas as ações exigem MFA e ficam na auditoria.
- Sonda de fontes (`pnpm probe` no worker): páginas, arquivos estruturados, indícios de API, robots.txt, código
  IBGE e catálogo do TSE. Conversor do CSV de eleitos do TSE (`pnpm tse:candidatos`) com conferência de cabeçalho.
- Sitemap com perfis e projetos publicados.

## Fase 2 — testado neste ambiente

- 59 testes unitários/integração (antes 46): motor de importação contra banco real (simulação sem gravar,
  idempotência, volta para revisão, rollback em referência inválida), robots.txt, extração de links, sondagem com
  respostas simuladas, conversor do TSE.
- E2E: 104 aprovados e 6 ignorados por decisão (fluxos administrativos só em telas ≥ 640 px), incluindo listas,
  perfil, projeto, estado vazio, axe WCAG 2.2 AA e rolagem horizontal nas novas páginas, acompanhar/deixar de
  acompanhar e importação → publicação com auditoria.

## Fase 2 — depende do VPS (rede)

- Rodar a sonda e o conversor do TSE: passo a passo em [docs/VALIDACAO-VPS-FASE2.md](docs/VALIDACAO-VPS-FASE2.md).
- Nenhum representante, projeto ou voto real foi carregado: este ambiente não acessa os portais.

---

# Fase 1 (02/12/2026)

## Concluído

- Monorepo pnpm + Turborepo (`apps/web`, `apps/worker`, 6 pacotes), TypeScript strict.
- Banco PostgreSQL 16 + PostGIS + pgvector + pg_trgm + unaccent; schema com ~55 tabelas cobrindo todas as
  entidades da especificação, 3 migrações, seed de referência (município, 7 papéis, 19 permissões, 8 fontes).
- Integridade: auditoria append-only, deduplicação por fonte + id externo, hash canônico, versionamento de documentos.
- Autenticação Better Auth (e-mail/senha; Google e Apple quando configurados), MFA TOTP com códigos de recuperação.
- RBAC (superadministrador, administrador, editor, moderador, analista, representante verificado, cidadão).
- Design system com a paleta da marca, modo escuro, aumento de letras, menu inferior no celular, PWA (manifest e ícones).
- Página inicial completa (busca, sugestões, 8 atalhos, 9 indicadores, feed com filtros) e 26 páginas de módulos
  que explicam fase prevista e dependências; páginas institucionais (sobre, metodologia, fontes, status,
  correções com formulário funcional, privacidade e termos em minuta), sitemap, robots e Open Graph.
- Painel `/admin`: visão geral, fontes/integrações, agentes e filas (pausar/retomar), usuários e papéis
  (conceder/remover, auditado), correções, auditoria, eventos de segurança.
- Worker permanente BullMQ: 11 filas + DLQ, retry exponencial, rate limit, agendamento persistente sincronizado
  com o painel, agente de infraestrutura e health check.
- Docker Compose de produção para VPS (Caddy HTTPS, web, worker, migrate, Postgres, Redis, MinIO, backup) e CI.

## Efetivamente testado (neste ambiente)

- `pnpm lint`, `pnpm typecheck`, `pnpm build`, `prettier --check`: aprovados.
- 46 testes unitários/integração (banco e Redis reais): aprovados. Detalhes em [docs/test-report.md](docs/test-report.md).
- 67 testes E2E Playwright em 5 perfis (desktop, Android, iPhone, celular 320 px, tablet), incluindo axe WCAG 2.2 AA,
  cadastro, bloqueio do painel, MFA obrigatório, login com 2º fator e concessão de papel auditada: aprovados
  (3 cenários administrativos são executados só em telas ≥ 640 px, por decisão).
- Servidor standalone do Next.js (layout da imagem Docker) respondendo com CSS e health check.
- Worker iniciado contra Postgres e Redis reais, `/health` e `/metrics` respondendo.
- Backup criptografado e restauração em banco separado (ida e volta conferida).
- `docker compose config` (dev e prod) e `caddy validate`: válidos.
- CI no GitHub (fabricioei/gravatai360): lint, typecheck, testes, build, E2E e build das imagens Docker aprovados.

## Não testado

- Subida completa do Compose de produção num servidor real (as imagens web, worker e Postgres já são construídas
  no CI do GitHub; falta rodar o conjunto no VPS).
- Emissão de certificado HTTPS e acesso pelo domínio real.
- Login com Google/Apple (sem credenciais).

## Depende de credenciais / do mantenedor

VPS e SSH; DNS de gravatai360.com.br; SMTP; OAuth Google/Apple; URL e token do OpenBot
(Fase 6); destino externo para backups; dados de "quem mantém e como é financiado"; contato do encarregado LGPD;
fotografia licenciada de Gravataí para a página inicial.

## Depende de dados externos

Todo conteúdo público (representantes, votações, finanças, licitações, obras, indicadores). Nenhuma fonte foi
validada; ver [DATA_SOURCES.md](DATA_SOURCES.md).

## Problemas conhecidos

- Privacidade e termos são minutas sem revisão jurídica.

## Próximas prioridades

1. Rodar a sonda de fontes e o conversor do TSE no VPS (docs/VALIDACAO-VPS-FASE2.md) e enviar o relatório.
2. Importação manual auditável no painel para fontes sem API.
