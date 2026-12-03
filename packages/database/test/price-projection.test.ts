import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { LicitaconItem } from "@g360/collectors";
import { prisma } from "../src/client";
import { projectLicitaconDocument } from "../src/licitacon-projection";
import { projectPriceReference } from "../src/price-projection";

// Município, fonte e itens fictícios, isolados dos demais testes.
let municipalityId = "";
let sourceId = "";
const KEY = "acucar mascavo|KG";

const item = (over: Partial<LicitaconItem> = {}): LicitaconItem => ({
  lote: "1",
  item: "1",
  descricao: "Açúcar mascavo (conforme termo de referência).",
  quantidade: "100.00",
  unidade: "KG",
  estimado: "10.00",
  homologado: "15.00",
  resultado: "A",
  bdiEstimado: "",
  bdiHomologado: "",
  ...over,
});

const row = {
  CD_ORGAO: "99902",
  NR_LICITACAO: "7",
  ANO_LICITACAO: "2025",
  CD_TIPO_MODALIDADE: "PCE",
  NR_PROCESSO: "7",
  ANO_PROCESSO: "2025",
  DS_OBJETO: "Aquisição fictícia de alimentos",
  VL_LICITACAO: "2000.00",
  VL_HOMOLOGADO: "1500.00",
};
const lic = (itens: LicitaconItem[]) => ({
  municipalityId,
  sourceId,
  externalId: "licitacon:99902:2025:PCE:7",
  url: "https://dados.tce.rs.gov.br/dataset/teste",
  data: { orgao: { code: "99902", name: "PM DE TESTE PREÇOS" }, row, itens },
});
const sample = (agencyCode: string, unitPrice: number) => ({
  agencyCode,
  agencyName: `PM ${agencyCode}`,
  year: 2025,
  procurement: `PRE ${agencyCode}/2025`,
  unitPrice,
  quantity: 50,
  url: null,
});
const ref = (prices: [string, number][]) => ({
  municipalityId,
  sourceId,
  externalId: "licitacon-preco:2025:teste",
  url: "https://dados.tce.rs.gov.br/dataset/licitacoes-consolidado-2025",
  data: {
    priceKey: KEY,
    year: 2025,
    description: "Açúcar mascavo",
    unit: "KG",
    samples: prices.map(([a, p]) => sample(a, p)),
    sourceYears: [2024, 2025],
    method: "licitacon-mediana-v1",
  },
});

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-precos" },
    update: {},
    create: {
      ibgeCode: "9999941",
      name: "Município Teste Preços",
      slug: "teste-precos",
      state: "RS",
    },
  });
  municipalityId = m.id;
  sourceId = (
    await prisma.publicSource.upsert({
      where: { slug: "teste-precos-fonte" },
      update: {},
      create: {
        slug: "teste-precos-fonte",
        name: "teste",
        publisher: "Teste",
        kind: "OPEN_DATA",
        baseUrl: "https://example.org/",
      },
    })
  ).id;
  await prisma.procurement.deleteMany({ where: { sourceId } });
  await prisma.priceReference.deleteMany({ where: { priceKey: KEY } });
});
afterAll(() => prisma.$disconnect());

describe("itens e referência de preço", () => {
  it("grava os itens com chave comparável (sem obra e sem item deserto)", async () => {
    const r = await projectLicitaconDocument(
      prisma,
      lic([
        item(),
        item({
          item: "2",
          descricao: "Pavimentação de via urbana",
          unidade: "M2",
          bdiHomologado: "20.95",
        }),
        item({
          item: "3",
          descricao: "Caneta esferográfica azul",
          unidade: "UN",
          homologado: "",
          resultado: "D",
        }),
      ]),
    );
    expect(r.outcome).toBe("created");
    const items = await prisma.procurementItem.findMany({
      where: { procurement: { sourceId } },
      orderBy: { number: "asc" },
    });
    expect(items.map((i) => [i.number, i.priceKey, i.year, i.result])).toEqual([
      [1, KEY, 2025, "A"],
      [2, null, 2025, "A"],
      [3, null, 2025, "D"],
    ]);
    expect(items[0]!.priceStatus).toBe("INSUFFICIENT");
  });

  it("marca acima da referência quando a base é suficiente", async () => {
    const r = await projectPriceReference(
      prisma,
      ref([
        ["100", 10],
        ["100", 11],
        ["200", 12],
        ["300", 10],
        ["400", 9],
      ]),
    );
    expect(r.outcome).toBe("created");
    const stored = await prisma.priceReference.findUniqueOrThrow({
      where: { priceKey_year: { priceKey: KEY, year: 2025 } },
    });
    expect([stored.sampleCount, stored.agencyCount, Number(stored.median)]).toEqual([5, 4, 10]);
    const it1 = await prisma.procurementItem.findFirstOrThrow({
      where: { procurement: { sourceId }, number: 1 },
    });
    expect(it1.priceStatus).toBe("ABOVE");
    expect(Number(it1.pricePct)).toBe(50);
    expect(it1.priceReferenceId).toBe(stored.id);
    expect(
      (
        await projectPriceReference(
          prisma,
          ref([
            ["100", 10],
            ["100", 11],
            ["200", 12],
            ["300", 10],
            ["400", 9],
          ]),
        )
      ).outcome,
    ).toBe("unchanged");
  });

  it("mantém a revisão humana quando a licitação muda na fonte", async () => {
    const it1 = await prisma.procurementItem.findFirstOrThrow({
      where: { procurement: { sourceId }, number: 1 },
    });
    await prisma.procurementItem.update({
      where: { id: it1.id },
      data: { priceReview: "DISMISSED", priceReviewNote: "Especificação orgânica" },
    });
    // Item 3 sai da fonte; item 1 muda de preço e continua acima.
    const r = await projectLicitaconDocument(
      prisma,
      lic([
        item({ homologado: "14.00" }),
        item({
          item: "2",
          descricao: "Pavimentação de via urbana",
          unidade: "M2",
          bdiHomologado: "20.95",
        }),
      ]),
    );
    expect(r.outcome).toBe("updated");
    const items = await prisma.procurementItem.findMany({ where: { procurement: { sourceId } } });
    expect(items).toHaveLength(2);
    const again = items.find((i) => i.number === 1)!;
    expect(again.id).toBe(it1.id);
    expect(again.priceReview).toBe("DISMISSED");
    expect(Number(again.pricePct)).toBe(40);
    expect(again.priceStatus).toBe("ABOVE");
  });

  it("não alerta com base pequena", async () => {
    await projectPriceReference(
      prisma,
      ref([
        ["100", 10],
        ["200", 10],
      ]),
    );
    const it1 = await prisma.procurementItem.findFirstOrThrow({
      where: { procurement: { sourceId }, number: 1 },
    });
    expect(it1.priceStatus).toBe("INSUFFICIENT");
  });
});
