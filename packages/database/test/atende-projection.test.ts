import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { AtendeCreditorDocument } from "@g360/collectors";
import { prisma } from "../src/client";
import { projectAtendeExpenses } from "../src/atende-projection";

// Município e fonte isolados. Documento fictício no formato do coletor atende.despesas.
let municipalityId = "";
let sourceId = "";
const CNPJ = "99888777000166";

const line = (o: Partial<AtendeCreditorDocument["linhas"][number]> = {}) => ({
  orgaoCodigo: "5",
  orgao: "SECRETARIA DE TESTE",
  unidadeCodigo: "1",
  unidade: "UNIDADE DE TESTE",
  fonteRecurso: "1500",
  fonteRecursoDescricao: "Recursos livres",
  empenhado: 1000,
  anulado: 100,
  liquidado: 800,
  retido: 0,
  pago: 700,
  ...o,
});

const doc = (linhas = [line()], cnpj: string | null = CNPJ): AtendeCreditorDocument => ({
  ano: 2026,
  ate: "09/12/2026",
  cnpj,
  nome: cnpj ? "EMPRESA TESTE ATENDE" : "Pessoas físicas",
  ...(cnpj ? {} : { credoresPessoaFisica: 3 }),
  linhas,
});

const input = (d: unknown, externalId = `despesas:2026:${CNPJ}`) => ({
  municipalityId,
  sourceId,
  externalId,
  url: "https://example.org/despesas",
  data: d,
});

async function cleanup() {
  if (sourceId) await prisma.expense.deleteMany({ where: { sourceId } });
  await prisma.supplier.deleteMany({ where: { document: CNPJ } });
}

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-atende" },
    update: {},
    create: {
      ibgeCode: "9999944",
      name: "Município Teste Atende",
      slug: "teste-atende",
      state: "RS",
    },
  });
  municipalityId = m.id;
  const s = await prisma.publicSource.upsert({
    where: { slug: "teste-atende" },
    update: {},
    create: {
      slug: "teste-atende",
      name: "Fonte teste Atende",
      publisher: "Teste",
      kind: "API",
      baseUrl: "https://example.org/",
    },
  });
  sourceId = s.id;
  await cleanup();
});

afterAll(async () => {
  await cleanup();
  await prisma.$disconnect();
});

describe("projeção das despesas do Atende.Net", () => {
  it("grava empenhado líquido, liquidado e pago ligados ao fornecedor", async () => {
    expect((await projectAtendeExpenses(prisma, input(doc()))).outcome).toBe("created");
    const rows = await prisma.expense.findMany({
      where: { sourceId },
      include: { supplier: true },
    });
    const by = Object.fromEntries(rows.map((r) => [r.stage, Number(r.amount)]));
    expect(by).toEqual({ COMMITTED: 900, LIQUIDATED: 800, PAID: 700 });
    expect(rows[0]).toMatchObject({ fiscalYear: 2026, month: 12, agency: "SECRETARIA DE TESTE" });
    expect(rows[0]!.supplier?.document).toBe(CNPJ);
  });

  it("não muda nada na mesma leitura e atualiza valor novo", async () => {
    expect((await projectAtendeExpenses(prisma, input(doc()))).outcome).toBe("unchanged");
    expect((await projectAtendeExpenses(prisma, input(doc([line({ pago: 750 })])))).outcome).toBe(
      "updated",
    );
    const paid = await prisma.expense.findFirstOrThrow({ where: { sourceId, stage: "PAID" } });
    expect(Number(paid.amount)).toBe(750);
  });

  it("apaga linha que sumiu da fonte", async () => {
    await projectAtendeExpenses(prisma, input(doc([line(), line({ unidadeCodigo: "2" })])));
    expect(await prisma.expense.count({ where: { sourceId } })).toBe(6);
    await projectAtendeExpenses(prisma, input(doc([line({ pago: 750 })])));
    expect(await prisma.expense.count({ where: { sourceId } })).toBe(3);
  });

  it("grava o grupo de pessoas físicas sem fornecedor", async () => {
    await projectAtendeExpenses(prisma, input(doc([line()], null), "despesas:2026:pf"));
    const pf = await prisma.expense.findFirstOrThrow({
      where: { sourceId, externalId: { startsWith: "despesas:2026:pf:" }, stage: "PAID" },
    });
    expect(pf.supplierId).toBeNull();
    expect(pf.description).toContain("pessoas físicas (3 credores");
  });

  it("ignora formato inesperado", async () => {
    expect((await projectAtendeExpenses(prisma, input({ ano: "x" }))).outcome).toBe("skipped");
  });
});
