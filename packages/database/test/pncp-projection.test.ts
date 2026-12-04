import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { pncpEditalUrl } from "@g360/shared";
import { prisma } from "../src/client";
import {
  knownAgencyCnpjs,
  linkPncpTwins,
  pncpInstant,
  projectPncpDocument,
  supplierKey,
} from "../src/pncp-projection";

// Município e fonte isolados para teste. Os registros são fictícios no formato do manual do PNCP.
let municipalityId = "";
let sourceId = "";
const URL_API = "https://pncp.gov.br/api/consulta/v1/contratacoes/publicacao?teste=1";

const contratacao = (over: Record<string, unknown> = {}) => ({
  numeroControlePNCP: "TESTE-CTR-1",
  numeroCompra: "7",
  anoCompra: 2026,
  processo: "77/2026",
  modalidadeId: 8,
  situacaoCompraNome: "Divulgada no PNCP",
  objetoCompra: "Compra fictícia de teste",
  valorTotalEstimado: 1500.25,
  dataPublicacaoPncp: "2026-03-10T09:30:00",
  orgaoEntidade: { cnpj: "00000000000191", razaosocial: "ÓRGÃO FICTÍCIO" },
  unidadeOrgao: { codigoIbge: 9999902, nomeUnidade: "Secretaria Fictícia" },
  ...over,
});

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: "teste-pncp" },
    update: {},
    create: { ibgeCode: "9999902", name: "Município Teste PNCP", slug: "teste-pncp", state: "RS" },
  });
  municipalityId = m.id;
  const s = await prisma.publicSource.upsert({
    where: { slug: "teste-pncp-fonte" },
    update: {},
    create: {
      slug: "teste-pncp-fonte",
      name: "Fonte de teste",
      publisher: "Teste",
      kind: "API",
      baseUrl: "https://example.org/",
    },
  });
  sourceId = s.id;
  await prisma.contract.deleteMany({ where: { sourceId } });
  await prisma.procurement.deleteMany({ where: { sourceId } });
  await prisma.supplier.deleteMany({ where: { document: "***.456.789-** PESSOA FICTÍCIA" } });
});
afterAll(() => prisma.$disconnect());

describe("projeção do PNCP", () => {
  it("interpreta horário sem fuso como Brasília", () => {
    expect(pncpInstant("2026-03-10T09:30:00")!.toISOString()).toBe("2026-03-10T12:30:00.000Z");
    expect(pncpInstant("2026-03-10T09:30:00Z")!.toISOString()).toBe("2026-03-10T09:30:00.000Z");
    expect(pncpInstant(null)).toBeNull();
  });

  it("nunca usa CPF sem máscara como chave de fornecedor", () => {
    expect(supplierKey("12345678901", "X")).toBeNull();
    expect(supplierKey("***.456.789-**", "Pessoa")).toBe("***.456.789-** PESSOA");
    expect(supplierKey("00.000.000/0001-91", "Empresa")).toBe("00000000000191");
  });

  it("cria, ignora repetição e versiona alteração de contratação", async () => {
    const input = (data: unknown) => ({
      municipalityId,
      sourceId,
      externalId: "contratacao:TESTE-CTR-1",
      url: URL_API,
      data,
    });
    expect((await projectPncpDocument(prisma, input(contratacao()))).outcome).toBe("created");
    expect((await projectPncpDocument(prisma, input(contratacao()))).outcome).toBe("unchanged");
    expect(
      (await projectPncpDocument(prisma, input(contratacao({ valorTotalHomologado: 1400 }))))
        .outcome,
    ).toBe("updated");
    const p = await prisma.procurement.findUniqueOrThrow({
      where: { sourceId_externalId: { sourceId, externalId: "TESTE-CTR-1" } },
    });
    expect(p.modality).toBe("DISPENSA");
    expect(p.version).toBe(2);
    expect(Number(p.awardedValue)).toBe(1400);
    expect(p.agency).toBe("Secretaria Fictícia");
    expect(p.editorial).toBe("VALIDATED");
    expect(await knownAgencyCnpjs(prisma, municipalityId)).toEqual(["00000000000191"]);
  });

  it("projeta contrato ligado à contratação e ao fornecedor mascarado", async () => {
    const r = await projectPncpDocument(prisma, {
      municipalityId,
      sourceId,
      externalId: "contrato:TESTE-CONTRATO-1",
      url: URL_API,
      data: {
        numeroControlePNCP: "TESTE-CONTRATO-1",
        numeroControlePNCPCompra: "TESTE-CTR-1",
        numeroContratoEmpenho: "9/2026",
        objetoContrato: "Contrato fictício",
        niFornecedor: "***.456.789-**",
        nomeRazaoSocialFornecedor: "Pessoa Fictícia",
        valorGlobal: 1400,
        dataAssinatura: "2026-03-20",
        dataVigenciaFim: "2026-12-31",
      },
    });
    expect(r.outcome).toBe("created");
    const c = await prisma.contract.findUniqueOrThrow({
      where: { sourceId_externalId: { sourceId, externalId: "TESTE-CONTRATO-1" } },
      include: { procurement: true, supplier: true },
    });
    expect(c.procurement?.externalId).toBe("TESTE-CTR-1");
    expect(c.supplier?.document).toBe("***.456.789-** PESSOA FICTÍCIA");
    expect(c.signedAt?.toISOString().slice(0, 10)).toBe("2026-03-20");
  });

  it("descarta contrato sem valor com explicação", async () => {
    const r = await projectPncpDocument(prisma, {
      municipalityId,
      sourceId,
      externalId: "contrato:TESTE-SEM-VALOR",
      url: URL_API,
      data: { numeroControlePNCP: "TESTE-SEM-VALOR" },
    });
    expect(r).toEqual({ outcome: "skipped", issue: expect.stringMatching(/sem valor/) });
  });
});

describe("mesma compra publicada duas vezes no PNCP", () => {
  const PORTAL = "[Portal de Compras Públicas] - ";
  const put = (id: string, over: Record<string, unknown>) =>
    projectPncpDocument(prisma, {
      municipalityId,
      sourceId,
      externalId: `contratacao:${id}`,
      url: URL_API,
      data: contratacao({ numeroControlePNCP: id, ...over }),
    });
  const dupOf = async (id: string) =>
    (
      await prisma.procurement.findUniqueOrThrow({
        where: { sourceId_externalId: { sourceId, externalId: id } },
        select: { duplicateOfId: true },
      })
    ).duplicateOfId;
  const idOf = async (id: string) =>
    (
      await prisma.procurement.findUniqueOrThrow({
        where: { sourceId_externalId: { sourceId, externalId: id } },
        select: { id: true },
      })
    ).id;

  it("junta o par único e mantém a publicação do Portal de Compras", async () => {
    // Par real observado: mesmo objeto, valor com diferença de centavos, mesmo dia.
    await put("TW-PORTAL-1", {
      objetoCompra: `${PORTAL}Aquisição de placas  de identificação veicular`,
      valorTotalEstimado: 7516.75,
      processo: "34/2026",
    });
    await put("TW-SEC-1", {
      objetoCompra: "Aquisição de placas de identificação veicular",
      valorTotalEstimado: 7516.67,
      processo: "506/2026",
      dataPublicacaoPncp: "2026-03-10T15:00:00",
    });
    // Mesmo objeto, valor diferente: não é a mesma publicação.
    await put("TW-PORTAL-2", {
      objetoCompra: `${PORTAL}Carteiras de identificação`,
      valorTotalEstimado: 1441,
    });
    await put("TW-SEC-2", { objetoCompra: "Carteiras de identificação", valorTotalEstimado: 135 });
    // Duas candidatas para o mesmo Portal: ambíguo, não junta.
    await put("TW-PORTAL-3", {
      objetoCompra: `${PORTAL}Material hospitalar`,
      valorTotalEstimado: 900,
    });
    await put("TW-SEC-3A", { objetoCompra: "Material hospitalar", valorTotalEstimado: 900 });
    await put("TW-SEC-3B", { objetoCompra: "Material hospitalar", valorTotalEstimado: 900.5 });
    // Modalidade diferente: não junta.
    await put("TW-PORTAL-4", { objetoCompra: `${PORTAL}Pneus`, valorTotalEstimado: 50 });
    await put("TW-SEC-4", { objetoCompra: "Pneus", valorTotalEstimado: 50, modalidadeId: 6 });

    expect(await linkPncpTwins(prisma, municipalityId)).toBe(1);
    expect(await dupOf("TW-SEC-1")).toBe(await idOf("TW-PORTAL-1"));
    expect(await dupOf("TW-PORTAL-1")).toBeNull();
    for (const id of ["TW-SEC-2", "TW-SEC-3A", "TW-SEC-3B", "TW-SEC-4"]) {
      expect(await dupOf(id)).toBeNull();
    }
    // Recalcular é idempotente; se a fonte mudar o valor, o par se desfaz.
    expect(await linkPncpTwins(prisma, municipalityId)).toBe(1);
    await put("TW-SEC-1", {
      objetoCompra: "Aquisição de placas de identificação veicular",
      valorTotalEstimado: 9000,
      processo: "506/2026",
    });
    expect(await linkPncpTwins(prisma, municipalityId)).toBe(0);
    expect(await dupOf("TW-SEC-1")).toBeNull();
  });

  it("monta o endereço da página pública da contratação no PNCP", () => {
    expect(
      pncpEditalUrl({
        orgaoEntidade: { cnpj: "87890992000158" },
        anoCompra: 2026,
        sequencialCompra: 1167,
      }),
    ).toBe("https://pncp.gov.br/app/editais/87890992000158/2026/1167");
    expect(pncpEditalUrl({ anoCompra: 2026, sequencialCompra: 1 })).toBeNull();
    expect(pncpEditalUrl(null)).toBeNull();
  });
});
