# Participação cidadã (Fase 5)

## Regra geral

Tudo o que um morador envia começa **pendente** e só aparece no site depois de uma decisão humana em
`/admin/moderacao`. Isso vale para perguntas, ideias, problemas do bairro e comentários. A triagem
automática (`contentSignals`) só destaca o que precisa de atenção, como CPF, telefone, e-mail, muitos
links ou texto todo em maiúsculas. Ela nunca publica nem recusa sozinha. Toda decisão vai para a auditoria
(`moderation.approve` / `moderation.reject`, `question.delivered`, `question.answered`, `idea.status`,
`report.status`, `consultation.create`).

Em público aparece só o **primeiro nome** de quem participou.

Limites por pessoa em 24 h: 3 ideias, 5 perguntas, 5 problemas e 20 comentários.

## Mural "O que você acha" (`/participacao`)

A página Participe abre com a pergunta "O que você acha de Gravataí?". O morador escolhe um tema
(`OPINION_TOPICS` em `@g360/shared`) e escreve até 1000 letras. A opinião é gravada em `comments`
com `targetType = "topic"` e `targetId` = slug do tema, entra na fila de `/admin/moderacao` como
"Opinião" e só aparece no mural depois de aprovada. Quando aprovada, o autor recebe um aviso no site.
O mural filtra por tema (`?tema=saude`) e a inicial mostra as três opiniões mais recentes (seção
"Sua voz").

O mural deixa claro que o Gravataí360 é independente: não abre protocolo nem substitui os canais
oficiais da Prefeitura.

## Comentários em ideias e problemas do bairro

Ideias publicadas e registros públicos do bairro aceitam comentários (`targetType` `idea` ou
`report`), com o mesmo fluxo: pendente, revisão humana, publicação só com o primeiro nome. O autor
vê o próprio comentário pendente com o aviso "aguardando moderação (só você vê)".

## Proteção contra spam e abuso (opiniões e comentários)

- Precisa de conta com a permissão `citizen.participate`.
- Limite de 20 mensagens por pessoa em 24 h (opiniões e comentários somados).
- O mesmo texto (ignorando acentos, maiúsculas e pontuação) não é aceito duas vezes em 24 h.
- Campo-isca invisível (`site`): se vier preenchido, o envio parece aceito mas nada é gravado.
- A triagem automática marca CPF, telefone, e-mail, excesso de links e texto todo em maiúsculas.

## Minha Voz (`/minha-voz`)

1. O morador pergunta a um representante publicado (pública ou privada) e recebe um protocolo interno
   `G360-AAAA-XXXXXX`. Esse protocolo é do Gravataí360, não é protocolo oficial do órgão.
2. A moderação aprova, o que autoriza o encaminhamento, ou recusa com motivo.
3. A equipe registra a entrega pelo canal oficial do gabinete.
4. Quando a resposta chega, a equipe publica o texto integral recebido.

Autor e apoiadores recebem um aviso no site a cada etapa.

## Ideias (`/ideias`)

Uma ideia aprovada recebe apoios (um por conta, e não é possível apoiar a própria). A equipe muda a
etapa da ideia, por exemplo "Encaminhada" ou "Respondida", e autor e apoiadores são avisados.

## Consultas públicas (`/consultas`)

As consultas são criadas em `/admin/consultas` e exigem a permissão `content.publish`. Cada conta dá
uma opinião e pode trocá-la até o encerramento. A página deixa claro que a consulta é consultiva e não
tem valor estatístico.

## Meu bairro: problemas urbanos (`/meu-bairro`)

- **Foto:** aceita JPG, PNG ou WebP até 8 MB. O servidor regrava a imagem em WebP, com no máximo
  1600 px. EXIF, GPS, modelo do aparelho e data da câmera são descartados, e o original nunca é
  guardado. O teste E2E confere que a foto servida não tem EXIF.
- **Local:**
  - Um ponto de referência escrito é obrigatório.
  - A localização do aparelho é opcional e arredondada para 3 casas decimais (cerca de 100 m), no
    aparelho e de novo no servidor.
  - Coordenadas claramente fora de Gravataí são recusadas, com uma caixa ampla. Essa caixa não é o
    limite oficial.
- **Duplicidade:** se houver um registro publicado e aberto do mesmo tipo a até 150 m, feito nos
  últimos 90 dias, o site mostra esse registro e sugere apoiá-lo. O morador pode confirmar que é outro
  problema. A moderação também pode marcar um registro como duplicado e indicar o original.
- **Visibilidade da foto:** a foto é servida por `/api/fotos/...` só quando o registro é público, ou
  para o autor e a moderação. Se o registro for recusado, a foto é apagada.
- **Andamento:** em moderação, registrado, encaminhado (com canal e protocolo oficial), recebido pelo
  órgão, resolvido ou duplicado.
- **Aviso no site:** registrar aqui não abre protocolo na Prefeitura, e em emergência a pessoa deve
  ligar 199 (Defesa Civil) ou 193 (Bombeiros).
- **Ainda não há mapa nem lista por bairro:** falta a fonte oficial dos limites dos bairros. A página
  oferece um link "ver no mapa" que abre o OpenStreetMap no ponto aproximado.

### Armazenamento das fotos

- **No VPS:** o MinIO do `docker-compose.prod.yml`. Exige `S3_ACCESS_KEY` e `S3_SECRET_KEY` no `.env`;
  o bucket `S3_BUCKET` (padrão `gravatai360`) é criado no primeiro envio. O backup do MinIO
  (volume `miniodata`) precisa entrar na rotina de backup do servidor, porque o backup diário cobre
  só o PostgreSQL.
- **Em desenvolvimento e testes:** a pasta local `UPLOAD_DIR` (padrão `.uploads/`, fora do git).

## Avisos (`/notificacoes`)

Por enquanto os avisos aparecem só no site (canal IN_APP), sem duplicar o mesmo evento. E-mail,
Web Push e WhatsApp dependem de credenciais (SMTP, VAPID, Meta) e de autorização, e não são enviados.
