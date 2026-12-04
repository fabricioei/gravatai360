import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@g360/database";
import { importNeighborhoods, parseNeighborhoods, tidyName } from "../src/neighborhoods";

// Município e bairros FICTÍCIOS (quadrados dentro da área de Gravataí, só para o teste).
const IBGE = "9999961";
const SLUG = "teste-bairros";
const sq = (lng: number, lat: number, d = 0.01) => ({
  type: "Polygon",
  coordinates: [
    [
      [lng, lat],
      [lng + d, lat],
      [lng + d, lat + d],
      [lng, lat + d],
      [lng, lat],
    ],
  ],
});
const file = {
  type: "FeatureCollection",
  features: [
    { properties: { CD_MUN: IBGE, NM_BAIRRO: "MORADA DO VALE I" }, geometry: sq(-51.0, -29.95) },
    { properties: { CD_MUN: IBGE, NM_BAIRRO: "Centro" }, geometry: sq(-50.98, -29.95) },
    { properties: { CD_MUN: "4300000", NM_BAIRRO: "Outra Cidade" }, geometry: sq(-51.0, -29.9) },
  ],
};
let mId = "";
let reportId = "";

beforeAll(async () => {
  const m = await prisma.municipality.upsert({
    where: { slug: SLUG },
    update: {},
    create: { ibgeCode: IBGE, name: "Município Teste Bairros", slug: SLUG, state: "RS" },
  });
  mId = m.id;
  await prisma.citizenReport.deleteMany({ where: { municipalityId: m.id } });
  await prisma.neighborhood.deleteMany({ where: { municipalityId: m.id } });
  const u = await prisma.user.upsert({
    where: { email: "bairros-teste@example.test" },
    update: {},
    create: { id: "u_teste_bairros", name: "Teste Bairros", email: "bairros-teste@example.test" },
  });
  const r = await prisma.citizenReport.create({
    data: {
      municipalityId: m.id,
      userId: u.id,
      category: "OTHER",
      description: "Ocorrência fictícia de teste dentro do bairro",
      status: "REGISTERED",
    },
  });
  reportId = r.id;
  await prisma.$executeRaw`UPDATE citizen_reports SET location = ST_SetSRID(ST_MakePoint(-50.995, -29.945), 4326) WHERE id = ${r.id}`;
});

afterAll(async () => {
  await prisma.citizenReport.deleteMany({ where: { municipalityId: mId } });
  await prisma.neighborhood.deleteMany({ where: { municipalityId: mId } });
  await prisma.$disconnect();
});

describe("bairros oficiais", () => {
  it("arruma a grafia sem trocar o nome", () => {
    expect(tidyName("MORADA DO VALE I")).toBe("Morada do Vale I");
    expect(tidyName("  Parque dos Anjos ")).toBe("Parque dos Anjos");
  });
  it("lê só os bairros do município e recusa coordenadas fora de latitude/longitude", () => {
    const p = parseNeighborhoods(file, { ibgeCode: IBGE });
    expect(p.features.map((f) => f.slug)).toEqual(["morada-do-vale-i", "centro"]);
    expect(p.nameField).toBe("NM_BAIRRO");
    const utm = {
      type: "FeatureCollection",
      features: [
        { properties: { CD_MUN: IBGE, NM_BAIRRO: "X" }, geometry: sq(490000, 6690000, 100) },
      ],
    };
    expect(() => parseNeighborhoods(utm, { ibgeCode: IBGE })).toThrow(/EPSG:4326/);
    expect(() => parseNeighborhoods({ type: "Feature" }, { ibgeCode: IBGE })).toThrow();
  });
  it("simula sem gravar, grava sem apagar e liga ocorrências ao polígono", async () => {
    const p = parseNeighborhoods(file, { ibgeCode: IBGE });
    const sim = await importNeighborhoods(prisma, p.features, {
      ibgeCode: IBGE,
      sourceUrl: "https://example.org/bairros",
      dryRun: true,
    });
    expect(sim.created).toEqual(["Morada do Vale I", "Centro"]);
    expect(await prisma.neighborhood.count({ where: { municipalityId: mId } })).toBe(0);

    const r = await importNeighborhoods(prisma, p.features, {
      ibgeCode: IBGE,
      sourceUrl: "https://example.org/bairros",
    });
    expect(r.linkedReports).toBe(1);
    const rep = await prisma.citizenReport.findUniqueOrThrow({
      where: { id: reportId },
      include: { neighborhood: true },
    });
    expect(rep.neighborhood?.slug).toBe("morada-do-vale-i");

    // Segunda importação só com um bairro: o outro continua (nada é apagado)
    const again = await importNeighborhoods(prisma, p.features.slice(1), {
      ibgeCode: IBGE,
      sourceUrl: "https://example.org/bairros",
    });
    expect(again.updated).toEqual(["Centro"]);
    expect(again.notInFile).toEqual(["morada-do-vale-i"]);
    expect(await prisma.neighborhood.count({ where: { municipalityId: mId } })).toBe(2);
  });
});
