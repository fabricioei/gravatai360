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

## Próximas etapas

2. Mapa interativo, bairros oficiais e páginas por bairro.
3. Moderação e administração (categorias, bairros, contatos, fusão de duplicadas, relatórios).
4. Encaminhamentos com fila de envios e notificações (e-mail liga com `SMTP_*`; WhatsApp só com
   autorização).
5. Painel dos vereadores (contas criadas só com autorização do Fabricio).
6. Ranking de atuação com metodologia pública.
7. IA para revisão humana e relatórios semanais/mensais em PDF e CSV.
