import { describe, expect, it } from "vitest";
import {
  blockedHostsFromEnv,
  copiedRun,
  parseDay,
  submissionBatchSchema,
  submissionItemSchema,
  verifySubmission,
  type SubmissionItem,
} from "../src";

// Itens FICTÍCIOS, só para testar as regras.
const now = new Date("2026-12-03T15:00:00-03:00");
const base: SubmissionItem = {
  id: "camara:sessao:2026-12-02",
  tipo: "nota",
  assunto: "camara",
  titulo: "Câmara aprova mudança no horário da feira do bairro",
  resumo:
    "Na sessão de terça, os vereadores aprovaram em primeiro turno a proposta que muda o horário da feira. O custo estimado informado é de R$ 12.500,00.",
  data: "2026-12-02",
  fonte: { url: "https://www.cmgravatai.rs.gov.br/sessao/123", nome: "Câmara", tipo: "oficial" },
  trechos: [
    "Aprovado em 1º turno o projeto que altera o horário da feira. Estimativa: R$ 12.500,00.",
  ],
};

describe("verificador de envios do OpenBot", () => {
  it("aceita nota com fonte oficial e números presentes nos trechos", () => {
    const r = verifySubmission(base, { now });
    expect(r.problems).toEqual([]);
    expect(r.ok).toBe(true);
    expect(r.sourceKind).toBe("official");
    expect(r.occurredAt?.toISOString()).toBe("2026-12-02T15:00:00.000Z");
  });

  it("recusa número que não está nos trechos", () => {
    const r = verifySubmission(
      { ...base, resumo: `${base.resumo} O total chega a R$ 40.000,00.` },
      { now },
    );
    expect(r.ok).toBe(false);
    expect(r.problems.join()).toMatch(/40000/);
  });

  it("recusa porcentagem que não está nos trechos", () => {
    const r = verifySubmission({ ...base, resumo: `${base.resumo} A alta foi de 15%.` }, { now });
    expect(r.problems.join()).toMatch(/15%/);
  });

  it("recusa fonte sem https, de rede local ou bloqueada", () => {
    for (const url of [
      "http://www.cmgravatai.rs.gov.br/x",
      "https://192.168.0.1/x",
      "https://localhost/x",
      "nada",
    ]) {
      expect(verifySubmission({ ...base, fonte: { ...base.fonte, url } }, { now }).ok).toBe(false);
    }
    const blocked = verifySubmission(
      { ...base, fonte: { url: "https://www.sobvigia.com.br/p/1", nome: "x", tipo: "imprensa" } },
      { now },
    );
    expect(blocked.problems.join()).toMatch(/não aceito/);
  });

  it("recusa fonte 'oficial' fora de domínio oficial e aceita como imprensa", () => {
    const fonte = {
      url: "https://jornal.exemplo.com.br/materia",
      nome: "Jornal",
      tipo: "oficial" as const,
    };
    expect(verifySubmission({ ...base, fonte }, { now }).ok).toBe(false);
    const press = verifySubmission({ ...base, fonte: { ...fonte, tipo: "imprensa" } }, { now });
    expect(press.ok).toBe(true);
    expect(press.sourceKind).toBe("press");
  });

  it("recusa resumo que copia a fonte", () => {
    const trecho =
      "A prefeitura informou que a obra da ponte será concluída até o fim do mês de março segundo o cronograma oficial";
    const r = verifySubmission(
      {
        ...base,
        resumo: `Segundo a nota, a obra da ponte será concluída até o fim do mês de março segundo o cronograma.`,
        trechos: [trecho],
      },
      { now },
    );
    expect(r.problems.join()).toMatch(/copia a fonte/);
    expect(copiedRun("palavras próprias e diferentes da fonte", [trecho])).toBeNull();
  });

  it("recusa data futura e nota antiga; sugestão antiga é aceita", () => {
    expect(verifySubmission({ ...base, data: "2026-12-20" }, { now }).ok).toBe(false);
    expect(verifySubmission({ ...base, data: "2024-01-10" }, { now }).ok).toBe(false);
    const old = verifySubmission(
      {
        ...base,
        tipo: "sugestao",
        data: "2024-01-10",
        sugestao: "Atualizar a situação do projeto para aprovado em primeiro turno.",
      },
      { now },
    );
    expect(old.ok).toBe(true);
  });

  it("exige o texto da sugestão", () => {
    const r = verifySubmission({ ...base, tipo: "sugestao" }, { now });
    expect(r.problems.join()).toMatch(/sugestao/);
  });

  it("valida formato do lote e do item", () => {
    expect(
      submissionBatchSchema.safeParse({ formato: "g360.openbot/v1", agente: "camara", itens: [{}] })
        .success,
    ).toBe(true);
    expect(
      submissionBatchSchema.safeParse({ formato: "outro", agente: "camara", itens: [{}] }).success,
    ).toBe(false);
    expect(submissionItemSchema.safeParse({ ...base, trechos: [] }).success).toBe(false);
    expect(submissionItemSchema.safeParse({ ...base, id: "com espaço" }).success).toBe(false);
    expect(submissionItemSchema.safeParse(base).success).toBe(true);
  });

  it("lê bloqueios extras do .env e datas", () => {
    expect(blockedHostsFromEnv(" Exemplo.com , ")).toEqual(["sobvigia.com.br", "exemplo.com"]);
    expect(parseDay("2026-02-30")).toBeNull();
  });
});
