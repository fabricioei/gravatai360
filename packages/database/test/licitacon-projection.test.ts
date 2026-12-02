import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client";
import {
  licitaconDate,
  licitaconMoney,
  processKey,
  projectLicitaconDocument,
} from "../src/licitacon-projection";

// Município e fontes isolados. Registros fictícios no formato do leiaute LicitaCon.
let municipalityId = "";
let sourceId = "";
let otherSourceId = "";
const URL_DS = "https://dados.tce.rs.gov.br/dataset/licitacoes-teste";

const row = (over: Record<string, string> = {}) => ({
  CD_ORGAO: "99901",
  NR_LICITACAO: "12",
  ANO_LICITACAO: "2025",
  CD_TIPO_MODALIDADE: "PRE",
  NR_PROCESSO: "345",
  ANO_PROCESSO: "2025",
  DS_OBJETO: "Aquisição fictícia",
  VL_LICITACAO: "1.000,00",
  VL_HOMOLOGADO: "950,50",
  DT_ABERTURA: "10/03/2025",
  CD_TIPO_FASE_ATUAL: "ADH",
  TP_RESULTADO_GLOBAL: "A",
  ...over,
});
const input = (r: Record<string, string>, externalId = "licitacon:99901:2025:PRE:12") => ({
  municipalityId,
  sourceId,
  externalId,
  url: URL_DS,
  data: { orgao: { code: "99901", name: "PM DE TESTE" }, row: r },
});

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-licitacon" },
    update: {},
    create: {
      ibgeCode: "9999931",
      name: "Município Teste LicitaCon",
      slug: "teste-licitacon",
      state: "RS",
    },
  });
  municipalityId = m.id;
  const mk = (slug: string) =>
    prisma.publicSource.upsert({
      where: { slug },
      update: {},
      create: {
        slug,
        name: slug,
        publisher: "Teste",
        kind: "OPEN_DATA",
        baseUrl: "https://example.org/",
      },
    });
  sourceId = (await mk("teste-licitacon-fonte")).id;
  otherSourceId = (await mk("teste-licitacon-pncp")).id;
  await prisma.procurement.deleteMany({ where: { sourceId: { in: [sourceId, otherSourceId] } } });
});
afterAll(() => prisma.$disconnect());

describe("projeção do LicitaCon", () => {
  it("converte valores, datas e números de processo do leiaute", () => {
    expect(licitaconMoney("1.000,00")).toBe(1000);
    expect(licitaconMoney("950,5")).toBe(950.5);
    expect(licitaconMoney("1234.56")).toBe(1234.56);
    expect(licitaconMoney("")).toBeNull();
    expect(licitaconDate("10/03/2025")!.toISOString()).toBe("2025-03-10T15:00:00.000Z");
    expect(licitaconDate("x")).toBeNull();
    expect(processKey("00345/2025")).toBe("345/2025");
    expect(processKey("345", "2025")).toBe("345/2025");
  });

  it("cria, ignora repetição e versiona alteração", async () => {
    expect((await projectLicitaconDocument(prisma, input(row()))).outcome).toBe("created");
    expect((await projectLicitaconDocument(prisma, input(row()))).outcome).toBe("unchanged");
    expect(
      (await projectLicitaconDocument(prisma, input(row({ VL_HOMOLOGADO: "900,00" })))).outcome,
    ).toBe("updated");
    const p = await prisma.procurement.findFirstOrThrow({
      where: { sourceId, externalId: "licitacon:99901:2025:PRE:12" },
    });
    expect(p.modality).toBe("PREGAO");
    expect(p.processNumber).toBe("345/2025");
    expect(Number(p.estimatedValue)).toBe(1000);
    expect(Number(p.awardedValue)).toBe(900);
    expect(p.status).toBe("Pregão Eletrônico · Adjudicação/Homologação · Adjudicado");
    expect(p.agency).toBe("PM DE TESTE");
    expect(p.sourceUrl).toBe(URL_DS);
    expect(p.version).toBe(2);
  });

  it("não duplica licitação que já veio do PNCP", async () => {
    await prisma.procurement.create({
      data: {
        municipalityId,
        sourceId: otherSourceId,
        externalId: "PNCP-TESTE-1",
        processNumber: "0077/2026",
        modality: "DISPENSA",
        object: "Dispensa fictícia",
        sourceUrl: "https://pncp.gov.br/",
        contentHash: "x",
      },
    });
    const r = row({
      NR_LICITACAO: "5",
      ANO_LICITACAO: "2026",
      CD_TIPO_MODALIDADE: "PRD",
      NR_PROCESSO: "77",
      ANO_PROCESSO: "2026",
    });
    expect(
      (await projectLicitaconDocument(prisma, input(r, "licitacon:99901:2026:PRD:5"))).outcome,
    ).toBe("duplicate");
    expect(await prisma.procurement.count({ where: { sourceId } })).toBe(1);
  });

  it("recusa valor negativo", async () => {
    const r = await projectLicitaconDocument(
      prisma,
      input(row({ VL_LICITACAO: "-1,00" }), "licitacon:99901:2025:PRE:99"),
    );
    expect(r.outcome).toBe("skipped");
  });
});
