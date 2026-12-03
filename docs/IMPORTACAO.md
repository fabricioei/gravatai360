# Importação manual auditável — formato `g360.legislativo/v1`

Usada para fontes sem API (Câmara, Prefeitura) e para o arquivo de eleitos do TSE.
Envio em **/admin/importacao**. O fluxo é: **1. Simular**, depois **2. Aplicar**, depois revisar e publicar em
/admin/representantes e /admin/projetos.

## Regras

- **Fonte obrigatória.** Cada mandato, contato, projeto, documento, sessão e voto tem `sourceUrl`.
  Ela precisa ser uma página pública em `https` onde o dado foi conferido.
- **Nada é publicado automaticamente.** Registros novos entram como "Aguardando revisão humana".
- **Alterações voltam para revisão.** Representante ou projeto publicado que muda volta para revisão.
  A exceção é quando só a data de verificação de um contato mudou.
- **Idempotente.** Reenviar o mesmo arquivo não duplica nada. As chaves naturais são:
  - representante: `slug`;
  - mandato: cargo + início;
  - contato: canal + valor;
  - projeto: `externalId`;
  - sessão: `externalId`;
  - voto: projeto + representante + data + turno.
- **Aditiva.** O que não está no arquivo não é apagado. Remover um contato ou marcar um mandato fora do
  exercício é feito no painel, e a ação fica na auditoria.
- **Tudo ou nada.** Qualquer referência não encontrada desfaz o lote inteiro.
- **Rastreável.** O arquivo aplicado fica guardado com hash SHA-256 (fonte `importacao-manual-legislativo`),
  junto com um registro de auditoria `legislative.import` (autor, contagens, itens que voltaram para revisão).
- **Permissões.**
  - Importar exige `content.edit` (Editor ou superior).
  - Arquivos com representantes exigem também `representatives.manage` (Administrador).
  - Publicar exige `content.publish`; para representantes, também `representatives.manage`.
- **Datas.**
  - Use `AAAA-MM-DD`. Data sem hora vale como meio-dia em Brasília.
  - Para hora exata, use ISO 8601 com fuso (`2026-03-10T19:30:00-03:00`).
- **Limite.** Até 4 MB por arquivo. Lotes maiores devem ser divididos.

## Estrutura

```jsonc
{
  "format": "g360.legislativo/v1",
  "source": {
    "description": "Vereadores em exercício — página oficial da Câmara",
    "url": "https://…", // página principal consultada
    "retrievedAt": "2026-12-02",
  },
  "parties": [{ "acronym": "SIGLA", "name": "Nome do partido", "tseNumber": 99 }],
  "representatives": [
    {
      "slug": "nome-parlamentar", // opcional: derivado de ballotName
      "fullName": "Nome completo",
      "ballotName": "Nome parlamentar",
      "photoUrl": "https://…", // opcional; exige photoSourceUrl
      "photoSourceUrl": "https://…",
      "bio": "…",
      "bioSourceUrl": "https://…", // opcionais
      "terms": [
        {
          "office": "COUNCILOR", // MAYOR | VICE_MAYOR | COUNCILOR
          "party": "SIGLA",
          "startDate": "2025-01-01",
          "endDate": "2028-12-31",
          "isActive": true,
          "note": "Suplente em exercício", // opcional
          "sourceUrl": "https://…",
        },
      ],
      "contacts": [
        {
          "channel": "EMAIL", // WHATSAPP INSTAGRAM FACEBOOK EMAIL PHONE WEBSITE X YOUTUBE TIKTOK OTHER
          "value": "gabinete@…",
          "label": "Gabinete",
          "sourceUrl": "https://…",
          "verifiedAt": "2026-12-02",
        },
      ],
      "elections": [
        // opcional: resultado oficial do TSE (gerado por `pnpm tse:candidatos`)
        {
          "year": 2024,
          "office": "COUNCILOR",
          "turn": 1, // turno que definiu o resultado
          "candidateNumber": "12345", // opcional
          "party": "SIGLA", // opcional
          "result": "Eleito por quociente partidário",
          "votes": 1234, // opcional, com votesSourceUrl
          "votesSourceUrl": "https://…",
          "declaredAssetsTotal": "150000.50", // opcional, com declaredAssetsCount e assetsSourceUrl
          "declaredAssetsCount": 3,
          "assetsSourceUrl": "https://…",
          "sourceUrl": "https://…",
        },
      ],
    },
  ],
  "projects": [
    {
      "externalId": "id-na-fonte", // identificador estável usado pela Câmara
      "kind": "PL",
      "number": 123,
      "year": 2026,
      "summary": "Ementa oficial",
      "stage": "FILED", // FILED IN_COMMITTEE READY_FOR_VOTE APPROVED REJECTED SANCTIONED VETOED PARTIALLY_VETOED PUBLISHED WITHDRAWN ARCHIVED
      "filedAt": "2026-02-01",
      "topics": ["Saúde"],
      "affectsTaxes": false,
      "fullTextUrl": "https://…",
      "sourceUrl": "https://…",
      "authors": [{ "name": "Nome como aparece na fonte", "representative": "slug-opcional" }],
      "documents": [
        { "kind": "parecer", "title": "Parecer da CCJ", "url": "https://…", "date": "2026-02-10" },
      ],
    },
  ],
  "sessions": [
    {
      "externalId": "sessao-…",
      "kind": "Ordinária",
      "number": "12",
      "date": "2026-03-10",
      "minutesUrl": "https://…",
      "agendaUrl": "https://…",
      "sourceUrl": "https://…",
      "attendance": [{ "representative": "slug", "present": true, "justification": "…" }],
    },
  ],
  "votes": [
    {
      "project": "id-na-fonte",
      "session": "sessao-…",
      "representative": "slug",
      "choice": "YES", // YES NO ABSTENTION ABSENT IMPEDED UNAVAILABLE
      "roundLabel": "1º turno",
      "result": "Aprovado",
      "votedAt": "2026-03-10",
      "sourceUrl": "https://…",
    },
  ],
  "laws": [
    {
      "kind": "Lei Ordinária", // ou Lei Complementar…
      "number": 4567,
      "year": 2026,
      "summary": "Ementa oficial",
      "sanctionedAt": "2026-03-20", // opcionais: só datas que constam da publicação
      "publishedAt": "2026-03-21",
      "effectiveFrom": "2026-03-21",
      "revokedAt": "2027-01-01",
      "project": "id-na-fonte", // opcional: projeto de origem (externalId)
      "officialUrl": "https://…", // texto oficial (Diário Oficial ou Câmara)
    },
  ],
  "decrees": [
    {
      "number": "12.345", // texto, como publicado
      "year": 2026,
      "summary": "Ementa oficial",
      "publishedAt": "2026-04-02",
      "officialUrl": "https://…",
    },
  ],
}
```

Leis e decretos entram como "Aguardando revisão" e são publicados em **Painel → Leis e decretos**.
A situação de vigência mostrada em `/legislacao` usa só as datas informadas: sem `effectiveFrom` o
portal exibe "Vigência não informada" em vez de supor que a lei está em vigor. Uma lei já publicada
que mudar em uma nova importação (por exemplo, revogação informada) volta para revisão. Cada projeto
só pode estar ligado a uma lei.

As referências a representantes, projetos e sessões podem apontar para itens do mesmo arquivo ou já
existentes no banco.

## Arquivo do TSE (eleitos)

O comando `pnpm tse:candidatos` converte o CSV de candidatos do Portal de Dados Abertos do TSE para este
formato, com prefeito, vice e vereadores **eleitos**.

- **Cabeçalho conferido.** Se faltar alguma coluna esperada, a conversão para e não gera nada.
- **Mandato preenchido.** Cada mandato recebe a nota "Confirmar exercício na Câmara/Prefeitura antes de publicar".
  Eleito não significa em exercício: há licenças, suplentes e cassações. A revisão humana confere isso na
  página oficial da Câmara.

O passo a passo para rodar no VPS está em [VALIDACAO-VPS-FASE2.md](VALIDACAO-VPS-FASE2.md).
