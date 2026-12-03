import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "../src/client";
import {
  agencyGroupWhere,
  camaraAgencyNames,
  filterProcurementIds,
} from "../src/procurement-filter";
import { siteSearch } from "../src/search";

// Município e contratos FICTÍCIOS, com os nomes de órgão como as fontes reais escrevem.
let municipalityId = "";
const ids: Record<string, string> = {};

beforeAll(async () => {
  municipalityId = (
    await prisma.municipality.upsert({
      where: { slug: "teste-filtro-orgao" },
      update: {},
      create: {
        ibgeCode: "9999933",
        name: "Município Teste Filtro",
        slug: "teste-filtro-orgao",
        state: "RS",
      },
    })
  ).id;
  const sourceId = (
    await prisma.publicSource.upsert({
      where: { slug: "teste-filtro-fonte" },
      update: {},
      create: {
        slug: "teste-filtro-fonte",
        name: "Fonte teste",
        publisher: "Teste",
        kind: "OPEN_DATA",
        baseUrl: "https://example.org/",
      },
    })
  ).id;
  await prisma.contract.deleteMany({ where: { municipalityId } });
  await prisma.procurement.deleteMany({ where: { municipalityId } });
  const mk = (key: string, agency: string | null, signedAt: string, editorial = "VALIDATED") =>
    prisma.contract
      .create({
        data: {
          municipalityId,
          sourceId,
          externalId: `filtro-${key}`,
          number: `${key}/2022`,
          object: `Serviço fictício ${key}`,
          agency,
          value: "1000.00",
          signedAt: new Date(`${signedAt}T00:00:00Z`),
          sourceUrl: "https://example.org/c",
          contentHash: key,
          editorial: editorial as "VALIDATED",
        },
      })
      .then((c) => (ids[key] = c.id));
  await mk("cm22", "CM DE GRAVATAI", "2022-05-10");
  await mk("cmpncp22", "CÂMARA MUNICIPAL DE GRAVATAÍ", "2022-12-31");
  await mk("cm23", "CM DE GRAVATAI", "2023-01-01");
  await mk("pm22", "PM DE GRAVATAÍ", "2022-03-01");
  await mk("saude22", "SECRETARIA MUNICIPAL DA SAUDE", "2022-07-07");
  await mk("oculto22", "CM DE GRAVATAI", "2022-08-08", "IMPORTED");
  await prisma.procurement.create({
    data: {
      municipalityId,
      sourceId,
      externalId: "filtro-lic",
      modality: "PREGAO",
      object: "Pregão fictício da Câmara",
      agency: "CM DE GRAVATAI",
      openingAt: new Date("2022-01-01T01:00:00Z"), // 31/12/2021 22h em Brasília
      sourceUrl: "https://example.org/l",
      contentHash: "lic",
      editorial: "VALIDATED",
    },
  });
});
afterAll(() => prisma.$disconnect());

describe("filtro por órgão e ano", () => {
  it("Câmara em 2022: pega 'CM DE' e 'Câmara Municipal', ignora outro ano, Prefeitura e não publicados", async () => {
    const r = await filterProcurementIds(prisma, municipalityId, {
      kind: "contract",
      agency: "camara",
      years: [2022],
    });
    expect(r.total).toBe(2);
    expect(r.ids).toEqual([ids.cmpncp22, ids.cm22]); // mais recente primeiro
  });

  it("Prefeitura inclui secretarias; sem ano, todos os anos", async () => {
    const pm = await filterProcurementIds(prisma, municipalityId, {
      kind: "contract",
      agency: "prefeitura",
      years: [2022],
    });
    expect(new Set(pm.ids)).toEqual(new Set([ids.pm22, ids.saude22]));
    const all = await filterProcurementIds(prisma, municipalityId, {
      kind: "contract",
      agency: "camara",
    });
    expect(all.total).toBe(3);
  });

  it("licitação usa o ano no fuso de Brasília", async () => {
    const y2021 = await filterProcurementIds(prisma, municipalityId, {
      kind: "procurement",
      agency: "camara",
      years: [2021],
    });
    expect(y2021.total).toBe(1);
    expect(
      (await filterProcurementIds(prisma, municipalityId, { kind: "procurement", years: [2022] }))
        .total,
    ).toBe(0);
  });

  it("nomes da Câmara para o Prisma dão o mesmo recorte do filtro em SQL", async () => {
    const names = await camaraAgencyNames(prisma, municipalityId);
    expect(names).toEqual(["CM DE GRAVATAI", "CÂMARA MUNICIPAL DE GRAVATAÍ"].sort());
    const visible = { municipalityId, editorial: "VALIDATED" as const };
    expect(
      await prisma.contract.count({ where: { ...visible, ...agencyGroupWhere("camara", names) } }),
    ).toBe(3);
    expect(
      await prisma.contract.count({
        where: { ...visible, ...agencyGroupWhere("prefeitura", names) },
      }),
    ).toBe(2);
    // Sem nenhum órgão da Câmara gravado: Câmara vazia, Prefeitura com tudo.
    expect(
      await prisma.contract.count({ where: { ...visible, ...agencyGroupWhere("camara", []) } }),
    ).toBe(0);
    expect(
      await prisma.contract.count({ where: { ...visible, ...agencyGroupWhere("prefeitura", []) } }),
    ).toBe(5);
  });

  it("busca por palavras acha 'Câmara' e o ano em contratos do TCE-RS ('CM DE GRAVATAI')", async () => {
    const hits = await siteSearch(prisma, municipalityId, "contratos camara 2022", {
      kinds: ["contract"],
    });
    expect(
      hits
        .slice(0, 2)
        .map((h) => h.id)
        .sort(),
    ).toEqual([ids.cm22, ids.cmpncp22].sort());
  });
});
