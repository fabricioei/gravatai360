import { describe, expect, it } from "vitest";
import { hashSource, type SummaryKind, type SummarySource } from "@g360/database/plain-summary";
import { processSummaryBatch, queueItem } from "../src/lib/openbot-summaries";

// Registros FICTÍCIOS, só para testar o fluxo.
const text = "Contrato: 31/2026\nObjeto: Reforma de escola\nValor: R$ 25.000,00";
const contract: SummarySource = {
  kind: "contract",
  id: "c1",
  municipalityId: "m",
  title: "Contrato 31/2026",
  url: "/contratos/c1",
  text,
  hash: hashSource(text),
};
const billText =
  "Tipo e número: Projeto de Lei 12/2026\nEmenta: Cria o programa de hortas nas escolas";
const bill: SummarySource = {
  kind: "billImpact",
  id: "b1",
  municipalityId: "m",
  title: "Projeto de Lei 12/2026",
  url: "/projetos-de-lei/b1",
  text: billText,
  hash: hashSource(billText),
};

function deps(opts: { existing?: { status: string; sourceHash: string }; room?: number } = {}) {
  const saved: { kind: SummaryKind; text: string; agent: string }[] = [];
  return {
    saved,
    deps: {
      room: opts.room ?? 10,
      loadSource: async (kind: SummaryKind, id: string) =>
        [contract, bill].find((s) => s.kind === kind && s.id === id) ?? null,
      existing: async () => opts.existing ?? null,
      save: async (d: { kind: SummaryKind; text: string; agent: string }) => {
        saved.push({ kind: d.kind, text: d.text, agent: d.agent });
      },
    },
  };
}

const batch = (resumos: unknown[]) => ({ formato: "g360.resumos/v1", agente: "g360", resumos });

describe("resumos escritos pelo OpenBot", () => {
  it("fila leva texto oficial, modo e hash", () => {
    expect(queueItem(bill)).toMatchObject({ tipo: "billImpact", modo: "impacto", hash: bill.hash });
    expect(queueItem(contract, true)).toMatchObject({ modo: "resumo", refazer: true });
  });

  it("recebe rascunho certo e guarda para revisão", async () => {
    const { saved, deps: d } = deps();
    const r = await processSummaryBatch(
      batch([
        {
          tipo: "contract",
          id: "c1",
          hash: contract.hash,
          resumo: "Reforma de escola por R$ 25.000,00.",
        },
        {
          tipo: "billImpact",
          id: "b1",
          hash: bill.hash,
          pontos: ["Se virar lei, escolas podem ter hortas."],
        },
      ]),
      d,
    );
    expect(r.ok && r.response.resultados.map((x) => x.situacao)).toEqual(["recebido", "recebido"]);
    expect(saved).toEqual([
      { kind: "contract", text: "Reforma de escola por R$ 25.000,00.", agent: "g360" },
      { kind: "billImpact", text: "Se virar lei, escolas podem ter hortas.", agent: "g360" },
    ]);
  });

  it("recusa número inventado sem gravar", async () => {
    const { saved, deps: d } = deps();
    const r = await processSummaryBatch(
      batch([
        { tipo: "contract", id: "c1", hash: contract.hash, resumo: "Reforma por R$ 90.000,00." },
      ]),
      d,
    );
    expect(r.ok && r.response.resultados[0]).toMatchObject({ situacao: "recusado" });
    expect(r.ok && r.response.resultados[0]!.problemas.join()).toContain("90000");
    expect(saved).toHaveLength(0);
  });

  it("recusa hash antigo, resumo já existente e formato errado", async () => {
    const stale = await processSummaryBatch(
      batch([{ tipo: "contract", id: "c1", hash: "a".repeat(64), resumo: "Reforma de escola." }]),
      deps().deps,
    );
    expect(stale.ok && stale.response.resultados[0]!.situacao).toBe("desatualizado");

    const dup = await processSummaryBatch(
      batch([{ tipo: "contract", id: "c1", hash: contract.hash, resumo: "Reforma de escola." }]),
      deps({ existing: { status: "PUBLISHED", sourceHash: contract.hash } }).deps,
    );
    expect(dup.ok && dup.response.resultados[0]!.situacao).toBe("ja_tem_resumo");

    const bad = await processSummaryBatch(
      batch([{ tipo: "nada", id: "c1", hash: contract.hash, resumo: "x" }, { id: "c1" }]),
      deps().deps,
    );
    expect(bad.ok && bad.response.resultados.map((x) => x.situacao)).toEqual([
      "recusado",
      "recusado",
    ]);

    expect((await processSummaryBatch({ formato: "outro" }, deps().deps)).ok).toBe(false);
  });

  it("refaz rascunho em revisão quando o texto oficial mudou", async () => {
    const { saved, deps: d } = deps({
      existing: { status: "AWAITING_REVIEW", sourceHash: "velho" },
    });
    const r = await processSummaryBatch(
      batch([{ tipo: "contract", id: "c1", hash: contract.hash, resumo: "Reforma de escola." }]),
      d,
    );
    expect(r.ok && r.response.resultados[0]!.situacao).toBe("recebido");
    expect(saved).toHaveLength(1);
  });

  it("respeita o teto diário", async () => {
    const { saved, deps: d } = deps({ room: 0 });
    const r = await processSummaryBatch(
      batch([{ tipo: "contract", id: "c1", hash: contract.hash, resumo: "Reforma de escola." }]),
      d,
    );
    expect(r.ok && r.response.resultados[0]!.situacao).toBe("recusado");
    expect(saved).toHaveLength(0);
  });
});
