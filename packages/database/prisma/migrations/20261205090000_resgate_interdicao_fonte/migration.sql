-- Etapa "Interdição dos serviços" com data e fonte públicas (pedido do Fabricio, 05/12/2026).
-- Só altera se a etapa ainda não foi editada no painel.
UPDATE "rescue_timeline_steps"
SET "status" = 'DONE',
    "date" = DATE '2026-11-17',
    "description" = 'A Secretaria Municipal da Saúde notificou a interdição do Anjos do Asfalto em 17/11/2026. O CVSR-RS suspendeu as atividades em 23/11/2026, após interdição da Vigilância Sanitária.',
    "sourceUrl" = 'https://www.abcmais.com/regiao/grupo-voluntario-anjos-do-asfalto-suspende-resgates-apos-interdicao-em-gravatai-prefeitura-aponta-falta-de-regulacao-medica/',
    "sourceLabel" = 'ABC+ (25/11/2026)',
    "documentUrl" = 'https://www.encontracachoeirinha.com.br/resgate-voluntario-em-gravatai-segundo-grupo-e-interditado/',
    "documentLabel" = 'Encontra Cachoeirinha (27/11/2026)',
    "updatedAt" = now()
WHERE "slug" = 'interdicao'
  AND "status" = 'AWAITING_DEFINITION'
  AND "date" IS NULL
  AND "sourceUrl" IS NULL;
