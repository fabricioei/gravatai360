# Meu Bairro, Minha Voz

> Você mostra o problema. A cidade acompanha. Os representantes respondem.

Evolução do antigo "Meu bairro" (Fase 5), entregue em etapas. Nada do que já existia foi removido: os
registros antigos ganharam protocolo, categoria e linha do tempo na migração.

## Etapa 1 (base)

- **Protocolo** público `G360-AAAA-NNNNNN` (contador por ano no fuso de Brasília, atômico em
  `report_protocol_counters`). Endereço da ocorrência: `/meu-bairro/ocorrencias/G360-2026-000001`.
  O endereço antigo `/meu-bairro/problemas/[id]` redireciona (308).
- **Categorias administráveis** (`report_categories`): nome, ícone Lucide de uma lista permitida
  (`REPORT_ICONS`), cor `#RRGGBB`, setor responsável (em branco até a equipe preencher com o órgão
  oficial conferido) e categoria legada equivalente. 14 categorias iniciais.
- **Até 5 fotos** por ocorrência (`report_media`), reduzidas no aparelho e regravadas no servidor em
  WebP sem EXIF/GPS. A moderação pode ocultar uma foto (`hidden`) sem recusar a ocorrência. Fotos de
  "depois" usam `phase = AFTER`. Vídeo fica para uma etapa própria (precisa de `ffmpeg` na imagem).
- **Anonimato público**: o site mostra "Morador anônimo"; a equipe sabe quem enviou.
- **Linha do tempo** (`report_events`): registrada, validada, encaminhada, entrega confirmada, órgão
  confirmou recebimento, vereador respondeu, providências solicitadas, em execução, solução informada,
  solução confirmada, reaberta. Eventos nunca são apagados. Registros antigos recebem eventos só com
  datas conhecidas; etapas sem data entram marcadas como "data aproximada".
- **Situações**: `RESOLVED` = solução confirmada (exige nota de como foi confirmada, ou confirmação de
  quem registrou). Resposta nunca resolve. `SOLUTION_REPORTED` aguarda confirmação; `REOPENED` volta ao
  fluxo (quem registrou pode reabrir com motivo de lista fixa).
- **Painel público** em `/meu-bairro` com filtros (período, bairro, categoria, situação) e 7
  indicadores calculados do banco a cada visita. Metodologia pública em `/meu-bairro/metodologia`.
- **Registro em 4 etapas** (`/meu-bairro/novo`): fotos (câmera ou galeria), local (GPS com
  autorização + rua/referência + bairro quando houver bairros oficiais), problema (categoria, título,
  descrição, ditado por voz quando o navegador oferece) e confirmação com escolha de identificação.
- **"Esse problema também me afeta"**: um apoio por conta (chave primária ocorrência + pessoa); quem
  registrou não conta.
- Open Graph com a primeira foto, link direto para WhatsApp e botão de compartilhar; ocorrências no
  sitemap.
- `Permissions-Policy` passou a permitir `microphone=(self)` para o ditado por voz.

## Etapa 2 (mapa e bairros)

- **Mapa** com MapLibre GL (código aberto) e o estilo gratuito do OpenFreeMap
  (`tiles.openfreemap.org`, sem chave). Pontos agrupados, cor da categoria por dentro e cor da situação
  na borda, mapa de calor, "minha localização" e balão com foto, título, bairro e link. Em
  `/meu-bairro?visao=mapa` o mapa usa os mesmos filtros da lista. Outro estilo pode ser usado com
  `NEXT_PUBLIC_MAP_STYLE_URL` (o host entra sozinho na CSP).
- **Escolher o ponto à mão** no passo 2 do formulário (toque ou arraste o marcador). Depois disso o
  servidor sugere a rua pelo Nominatim (OpenStreetMap) e o bairro pelo polígono oficial. A consulta só
  acontece quando a pessoa marca o ponto, no máximo 1 por segundo, com cache e identificação do site,
  como pede a política de uso do Nominatim. `GEOCODER=off` desliga a sugestão de rua.
- **Páginas por bairro** em `/meu-bairro/<bairro>`: indicadores, mapa com o contorno, mais recentes,
  mais apoiadas, histórico de melhorias e botão "Registrar um problema aqui" (o bairro já vem
  escolhido). Os vereadores que atuaram no bairro entram com o painel dos vereadores (etapa 5).

### Carregar os bairros oficiais (VPS)

Fonte recomendada: a malha de bairros do Censo 2022 do IBGE, que reúne os bairros instituídos por lei
municipal. Confira no site do IBGE se Gravataí (código 4309209) está na malha; se não estiver, use o
arquivo oficial da Prefeitura.

1. Converta o shapefile para GeoJSON em latitude/longitude (EPSG:4326), só com Gravataí:

   ```sh
   ogr2ogr -f GeoJSON -t_srs EPSG:4326 -where "CD_MUN = '4309209'" bairros.geojson BR_bairros_CD2022.shp
   ```

2. Simule (não grava nada) e confira os nomes:

   ```sh
   pnpm --filter @g360/worker bairros:importar /caminho/completo/bairros.geojson --fonte https://<página oficial> --simular
   ```

3. Rode sem `--simular`. Cria ou atualiza os bairros pelo nome, grava o polígono e liga as ocorrências
   sem bairro ao polígono que contém o ponto. Nunca apaga bairros; os que não estão no arquivo só
   aparecem na lista do resultado. Se o campo do nome não for `NM_BAIRRO`, use `--campo-nome`.

### Alternativa não oficial: OpenStreetMap

A malha de bairros do IBGE 2022 não inclui Gravataí, e a Prefeitura não publica o arquivo dos bairros
(em 04/12/2026). Enquanto isso, dá para usar os bairros que o OpenStreetMap tiver desenhados. As páginas
mostram "Limites aproximados do OpenStreetMap (não oficial)" com o crédito exigido pela licença ODbL.

1. Gere o arquivo (consulta o Overpass; só grava se houver polígonos de bairro):

   ```sh
   pnpm --filter @g360/worker bairros:osm /tmp/bairros-osm.geojson
   ```

   O resultado lista quantos bairros têm contorno, quais existem só como ponto (sem limite), quais
   ficaram de fora por contorno aberto e quais não são bairros (o município, distritos e condomínios).
   No container o usuário é `app`: grave em `/tmp` ou use `-` para mandar o GeoJSON à saída padrão.

   Resultado no VPS em 04/12/2026: o OSM devolveu 8 contornos, mas eram o município, distritos e um
   condomínio (agora filtrados), e 158 bairros só como ponto. Não vale carregar; a saída é o arquivo
   oficial.

2. Simule e depois carregue com o importador de sempre:

   ```sh
   pnpm --filter @g360/worker bairros:importar /tmp/bairros-osm.geojson \
     --fonte https://www.openstreetmap.org/copyright --campo-nome nome --simular
   ```

Quando o arquivo oficial chegar, importe-o com a fonte oficial: os bairros com o mesmo nome são
atualizados (polígono e fonte) e o aviso de "não oficial" some.

## Próximas etapas

3. Moderação e administração (categorias, bairros, contatos, fusão de duplicadas, relatórios).
4. Encaminhamentos com fila de envios e notificações (e-mail liga com `SMTP_*`; WhatsApp só com
   autorização).
5. Painel dos vereadores (contas criadas só com autorização do Fabricio).
6. Ranking de atuação com metodologia pública.
7. IA para revisão humana e relatórios semanais/mensais em PDF e CSV.

## Etapa 3: painel da equipe (/admin/meu-bairro)

- **Ocorrências**: lista com busca por protocolo/título/rua, filtros de situação, categoria e bairro, e
  contagem por situação. "Exportar CSV" baixa a lista filtrada sem dado pessoal (sem nome, e-mail,
  telefone nem descrição); cada exportação fica na auditoria.
- **Página da ocorrência**: ocultar/mostrar foto (com motivo; a foto oculta some do site e continua
  guardada), mudar a situação (a mesma regra de antes: resposta sozinha nunca resolve), juntar a uma
  ocorrência original (a repetida vira "Duplicada" e os apoios passam para a original, sem contar a mesma
  pessoa duas vezes), corrigir texto, categoria e bairro (com motivo; o texto anterior fica só na
  auditoria) e a linha do tempo completa, inclusive etapas só da equipe.
- **Categorias** (permissão de editor): criar, renomear, trocar ícone, cor, setor sugerido, ordem e
  ativar/desativar. Categoria não é apagada para não quebrar ocorrências antigas.
- **Bairros**: só leitura, com origem do contorno (oficial, OpenStreetMap ou sem contorno). Os bairros
  vêm do comando `bairros:importar`.
- A seção "Ocorrências publicadas" da Moderação virou um link para cá; a aprovação de novas ocorrências
  continua na Moderação.

## Registro em 3 passos e "Quem resolve"

- O formulário /meu-bairro/novo tem 3 passos: **o que é** (categoria), **onde fica** (localização ou
  rua) e **conte e envie** (descrição curta, foto opcional, título opcional). Sem título, o servidor usa
  "Categoria: local". A descrição precisa de 10 letras.
- **Quem resolve** (/admin/meu-bairro/orgaos, permissão de editor): cadastro dos órgãos (secretaria,
  autarquia, concessionária) com nome oficial, sigla, canais oficiais, página oficial, **fonte oficial
  obrigatória** e **data da conferência**. Em Categorias, cada categoria é ligada ao órgão.
- O morador vê "Para onde vai" ao escolher a categoria e no envio, e "Quem resolve" na página da
  ocorrência, com a fonte e a data. Sem órgão cadastrado, o texto diz que a equipe identifica o setor da
  Prefeitura e encaminha pelo canal oficial (nada é inventado).
- O envio ao órgão continua sendo feito pela equipe (situação "Encaminhada", com o órgão já preenchido).
  Envio automático por e-mail ou WhatsApp a órgãos e vereadores só depois de autorização.
- A migração `20261204160000_public_agencies_seed` já cadastra 5 órgãos copiados da página oficial
  "Telefones úteis" (gravatai.atende.net/cidadao/pagina/telefones-uteis, conferida em 04/12/2026):
  SEINFRA (buracos, iluminação, alagamentos, lixo, praças), SEMURB (transporte público e sinalização),
  SEMA (meio ambiente), SMS (saúde) e Ouvidoria Geral (outros). Pavimentação, esgoto, calçadas e obras
  abandonadas ficam sem órgão até a equipe confirmar. A migração não altera categorias já ligadas.
- Vereadores não têm bairro oficial (são eleitos pela cidade toda); por isso a ocorrência fica pública
  para todos acompanharem, sem atribuir um vereador ao bairro.
