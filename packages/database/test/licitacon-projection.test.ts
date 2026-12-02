import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client";
import {
  amendmentKind,
  licitaconDate,
  projectLicitaconContrato,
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
  await prisma.contract.deleteMany({ where: { sourceId: { in: [sourceId, otherSourceId] } } });
  await prisma.procurement.deleteMany({ where: { sourceId: { in: [sourceId, otherSourceId] } } });
  await prisma.supplier.deleteMany({
    where: { document: { in: ["00000000000192", "***.456.789-** PESSOA FICTÍCIA LICITACON"] } },
  });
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

const contrato = (over: Record<string, string> = {}, alteracoes: unknown[] = []) => ({
  orgao: { code: "99901", name: "PM DE TESTE" },
  row: {
    CD_ORGAO: "99901",
    NR_LICITACAO: "12",
    ANO_LICITACAO: "2025",
    CD_TIPO_MODALIDADE: "PRE",
    NR_CONTRATO: "40",
    ANO_CONTRATO: "2025",
    TP_INSTRUMENTO: "C",
    TP_DOCUMENTO: "J",
    NR_DOCUMENTO: "00000000000192",
    DT_INICIO_VIGENCIA: "01/04/2025",
    DT_FINAL_VIGENCIA: "31/03/2026",
    VL_CONTRATO: "12.000,00",
    DT_ASSINATURA: "28/03/2025",
    DS_OBJETO: "Fornecimento fictício",
    ...over,
  },
  contratado: { nome: "EMPRESA FICTÍCIA LICITACON", tipoPessoa: "J" },
  alteracoes,
});
const cInput = (data: unknown, externalId = "licitacon:99901:2025:PRE:12:C:40/2025") => ({
  municipalityId,
  sourceId,
  externalId,
  url: "https://portal.tce.rs.gov.br/licitacon-cidadao/teste",
  data,
});
const aditivo = {
  sq: "1",
  operacao: "PRZ",
  outraOperacao: "",
  diasNovoPrazo: "180",
  acrescimo: "1.200,00",
  reducao: "",
};

describe("projeção de contratos do LicitaCon", () => {
  it("descreve o aditivo pelo que ele muda", () => {
    expect(amendmentKind(aditivo)).toBe("acréscimo de valor, prazo (180 dias)");
    expect(
      amendmentKind({
        ...aditivo,
        acrescimo: "",
        diasNovoPrazo: "",
        outraOperacao: "Troca de fiscal",
      }),
    ).toBe("Troca de fiscal");
  });

  it("grava contrato ligado à licitação, fornecedor e aditivos; repetição não muda nada", async () => {
    expect((await projectLicitaconContrato(prisma, cInput(contrato({}, [aditivo])))).outcome).toBe(
      "created",
    );
    expect((await projectLicitaconContrato(prisma, cInput(contrato({}, [aditivo])))).outcome).toBe(
      "unchanged",
    );
    const c = await prisma.contract.findFirstOrThrow({
      where: { sourceId, externalId: "licitacon:99901:2025:PRE:12:C:40/2025" },
      include: { supplier: true, amendments: true, procurement: true },
    });
    expect(c.number).toBe("40/2025");
    expect(Number(c.value)).toBe(12000);
    expect(c.signedAt!.toISOString().slice(0, 10)).toBe("2025-03-28");
    expect(c.endsAt!.toISOString().slice(0, 10)).toBe("2026-03-31");
    expect(c.supplier?.document).toBe("00000000000192");
    expect(c.supplier?.name).toBe("EMPRESA FICTÍCIA LICITACON");
    expect(c.procurement?.externalId).toBe("licitacon:99901:2025:PRE:12");
    expect(c.amendments.map((a) => [a.number, a.kind, Number(a.valueDelta)])).toEqual([
      ["1", "acréscimo de valor, prazo (180 dias)", 1200],
    ]);
    // Aditivo removido na fonte some daqui também
    expect((await projectLicitaconContrato(prisma, cInput(contrato()))).outcome).toBe("updated");
    expect(await prisma.contractAmendment.count({ where: { contractId: c.id } })).toBe(0);
  });

  it("pessoa física: CPF mascarado mais nome como chave, nunca o CPF completo", async () => {
    const data = {
      ...contrato({ TP_DOCUMENTO: "F", NR_DOCUMENTO: "***.456.789-**", NR_CONTRATO: "7" }),
      contratado: { nome: "PESSOA FICTÍCIA LICITACON", tipoPessoa: "F" },
    };
    expect(
      (await projectLicitaconContrato(prisma, cInput(data, "licitacon:99901:2025:PRE:12:C:7/2025")))
        .outcome,
    ).toBe("created");
    const c = await prisma.contract.findFirstOrThrow({
      where: { sourceId, externalId: "licitacon:99901:2025:PRE:12:C:7/2025" },
      include: { supplier: true },
    });
    expect(c.supplier?.document).toBe("***.456.789-** PESSOA FICTÍCIA LICITACON");
  });

  it("não duplica contrato que já veio do PNCP", async () => {
    const supplier = await prisma.supplier.findUniqueOrThrow({
      where: { document: "00000000000192" },
    });
    await prisma.contract.create({
      data: {
        municipalityId,
        sourceId: otherSourceId,
        externalId: "PNCP-CONTRATO-TESTE",
        number: "99/2025",
        supplierId: supplier.id,
        object: "Mesmo contrato no PNCP",
        value: 3000,
        signedAt: new Date("2025-06-10T00:00:00Z"),
        sourceUrl: "https://pncp.gov.br/",
        contentHash: "x",
      },
    });
    const data = contrato({
      NR_CONTRATO: "99",
      VL_CONTRATO: "3.000,00",
      DT_ASSINATURA: "10/06/2025",
    });
    expect(
      (
        await projectLicitaconContrato(
          prisma,
          cInput(data, "licitacon:99901:2025:PRE:12:C:99/2025"),
        )
      ).outcome,
    ).toBe("duplicate");
  });
});
