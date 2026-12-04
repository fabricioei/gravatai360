-- Órgãos responsáveis do Meu Bairro, copiados da página oficial "Telefones úteis" da Prefeitura de
-- Gravataí (https://gravatai.atende.net/cidadao/pagina/telefones-uteis), conferida em 04/12/2026.
-- Só cria o que não existe e só liga categorias ainda sem órgão: não desfaz escolhas feitas no painel.
-- Categorias sem órgão explícito na fonte (pavimentação, esgoto, calçadas, obras abandonadas) ficam
-- sem órgão até a equipe confirmar.

INSERT INTO "public_agencies" ("id", "name", "acronym", "channels", "url", "sourceUrl", "checkedAt", "updatedAt") VALUES
  ('ag_seinfra', 'Secretaria Municipal de Infraestrutura', 'SEINFRA',
   E'Serviços gerais (tapa-buracos, bueiros, drenagem pluvial, limpeza e manutenção das redes): 51 3600-7683\nTroca de lâmpadas: 51 3600-7516 e 51 3600-7505\nLimpeza urbana, coleta de inertes e coleta seletiva: 51 3600-7508, 51 3600-7509 e 51 3600-7503\nPraças e podas: 51 3600-7504\nE-mail: seinfra@gravatai.rs.gov.br',
   NULL, 'https://gravatai.atende.net/cidadao/pagina/telefones-uteis', DATE '2026-12-04', now()),
  ('ag_semurb', 'Secretaria Municipal de Mobilidade Urbana', 'SEMURB',
   E'Setor de transporte: 51 3600-7114 / 51 3600-7115 (WhatsApp 51 3600-7115)\nDiretoria de trânsito: 51 3600-7104\nFiscalização de trânsito (emergência): 118 / 51 3600-7107\nE-mail: semurb@gravatai.rs.gov.br',
   NULL, 'https://gravatai.atende.net/cidadao/pagina/telefones-uteis', DATE '2026-12-04', now()),
  ('ag_sema', 'Secretaria Municipal de Meio Ambiente, Sustentabilidade e Bem-Estar Animal', 'SEMA',
   E'51 3191-5163 / 51 3191-5161\nE-mail: sema.secretario@gravatai.rs.gov.br',
   NULL, 'https://gravatai.atende.net/cidadao/pagina/telefones-uteis', DATE '2026-12-04', now()),
  ('ag_sms', 'Secretaria Municipal da Saúde', 'SMS',
   E'Ouvidoria SUS: 51 3600-7264 (sms.ouvidoria@gravatai.rs.gov.br)\nVigilância Sanitária: 51 3600-7740 / 51 3600-7741\nNúcleo de Endemias: 51 3600-7908 / 51 3600-7909',
   NULL, 'https://gravatai.atende.net/cidadao/pagina/telefones-uteis', DATE '2026-12-04', now()),
  ('ag_ouvidoria', 'Ouvidoria Geral da Prefeitura de Gravataí', NULL,
   E'51 3600-7028 / 51 3191-5028\nE-mail: smat.ouvidoria@gravatai.rs.gov.br',
   NULL, 'https://gravatai.atende.net/cidadao/pagina/telefones-uteis', DATE '2026-12-04', now())
ON CONFLICT ("id") DO NOTHING;

UPDATE "report_categories" SET "agencyId" = CASE "slug"
    WHEN 'buracos-nas-ruas' THEN 'ag_seinfra'
    WHEN 'iluminacao-publica' THEN 'ag_seinfra'
    WHEN 'alagamentos' THEN 'ag_seinfra'
    WHEN 'lixo-e-descarte-irregular' THEN 'ag_seinfra'
    WHEN 'pracas-e-parques' THEN 'ag_seinfra'
    WHEN 'transporte-publico' THEN 'ag_semurb'
    WHEN 'sinalizacao' THEN 'ag_semurb'
    WHEN 'meio-ambiente' THEN 'ag_sema'
    WHEN 'saude-publica' THEN 'ag_sms'
    WHEN 'outros-problemas' THEN 'ag_ouvidoria'
  END
WHERE "agencyId" IS NULL
  AND "slug" IN ('buracos-nas-ruas', 'iluminacao-publica', 'alagamentos', 'lixo-e-descarte-irregular',
                 'pracas-e-parques', 'transporte-publico', 'sinalizacao', 'meio-ambiente',
                 'saude-publica', 'outros-problemas');
