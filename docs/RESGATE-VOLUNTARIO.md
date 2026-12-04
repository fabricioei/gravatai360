# Gravataí pela Vida — Resgate Voluntário

Central de mobilização e acompanhamento da regularização dos grupos de resgate voluntário de Gravataí,
em `/resgate-voluntario`. Apartidária: nenhum número, data, posicionamento ou foto é publicado sem fonte;
o que não foi conferido aparece como "Aguardando definição" ou "Dados aguardando confirmação".

## Etapa 1 (esta entrega)

- **Primeira dobra**: título, subtítulo, 4 botões (Eu apoio, Acompanhar o PL, Conhecer a proposta,
  Compartilhar) e indicadores calculados do banco a cada visita (assinaturas confirmadas, apoiadores com
  foto, bairros participantes, situação da proposta). Foto real só se cadastrada no painel com crédito.
- **Eu apoio (molduras)**: foto da galeria ou selfie, arrastar, zoom (botões, barra, roda, pinça e
  teclado), 4 frases editáveis no painel, formatos quadrado 1080×1080, Stories 1080×1920 e perfil
  circular. A imagem é montada num `<canvas>` no aparelho: **a foto não vai ao servidor**. Baixar ou
  compartilhar (menu nativo do celular com o arquivo; sem ele, baixa e abre o WhatsApp) conta um
  **apoiador único** por um código anônimo do aparelho (HMAC no servidor, tabela
  `rescue_supporter_devices`).
- **Abaixo-assinado** ("Por uma política permanente de resgate voluntário em Gravataí"): nome, bairro,
  e-mail, mensagem opcional, consentimento obrigatório (versão `RESCUE_CONSENT_VERSION`) e autorização
  opcional de publicar o nome. Validação por e-mail com link de 48 h e **botão** na página do link (robôs
  de e-mail não confirmam sozinhos). Duplicidade barrada por HMAC do e-mail normalizado (Gmail sem pontos
  e sem `+etiqueta`). Resposta sempre neutra (ninguém descobre se um e-mail já assinou). Depois da
  confirmação o e-mail é apagado. Revogação pelo link do e-mail apaga a linha. Pendentes são apagadas
  7 dias após vencer (`purgeExpiredPersonalData`). Aviso fixo: não é iniciativa popular formal.
- **Mural**: recado com nome/bairro opcionais, para quem é o apoio, e foto com moldura **só com
  autorização específica**; tudo moderado. A foto é regravada (WebP, sem EXIF) e servida por
  `/api/fotos/resgate/…` só depois de aprovada. Quem envia recebe um link privado para apagar.
- **Proposta (SCAPH-Voluntário)**, **linha do tempo** (12 etapas, nascem "Aguardando definição"),
  **Como podemos resolver?** (8 pontos), **compartilhar** (WhatsApp, menu nativo, QR Code), imagem
  Open Graph própria, sitemap e item no mapa do site.
- **Antispam**: armadilha escondida, tempo mínimo de 3 s e limite por IP (hash) por hora:
  10 assinaturas, 5 recados, 5 sugestões, 30 contagens de aparelho.

### Painel (`/admin/resgate`)

Visão geral (pendências, assinaturas por bairro), Assinaturas (busca, corrigir grafia do bairro,
remover com motivo, **exportar CSV** para a Câmara: nome só de quem autorizou, sem e-mail, bairros com
menos de 3 como "menos de 3"), Depoimentos (moderação do mural e das mensagens do abaixo-assinado),
Molduras, Projeto de Lei (protocolo, links, situação com fonte, texto do custo, vínculo com o módulo
legislativo), Linha do tempo (concluída/em andamento exigem fonte https; concluída exige data ou
observação) e Configurações (abrir/fechar assinaturas, foto da primeira dobra com crédito, campanha
parceira). Toda alteração vai para a auditoria.

## O que precisa estar ligado no VPS

- **SMTP** (`SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASSWORD`, `SMTP_FROM`). Sem SMTP o
  abaixo-assinado mostra que a confirmação está indisponível e não grava assinaturas.
- `NEXT_PUBLIC_SITE_URL=https://gravatai360.com.br` (links do e-mail e QR Code).
- Migração `20261204170000_resgate_voluntario` (cria as tabelas e o conteúdo inicial sem fatos).

## Próximas etapas

2. Painel dos vereadores (posicionamento documentado separado do voto oficial), contato com
   representantes, radar de compromissos, biblioteca de documentos e sugestões moderadas.
3. Mapa de apoio por bairro, evolução diária, impacto social, relatório PDF e monitor de novidades.

## Integração com a campanha da GPSRS

A página `gpsrs.com.br/eu-apoio` não é alterada por este repositório. Os apoios de lá não são somados
aqui (evita contar a mesma pessoa duas vezes) e nada é migrado. O botão "Acompanhe a luta pela
regularização" na página da GPSRS depende de alteração no site dela.
