import { afterAll, describe, expect, it } from "vitest";
import { prisma } from "@g360/database";
import { parseNeighborhoods } from "../src/neighborhoods";
import { buildFeatureCollection, overpassQuery, parseOverpass } from "../src/neighborhoods-osm";

// Resposta do Overpass FICTÍCIA: um bairro em dois trechos de contorno, um só com ponto e um aberto.
const pts = (c: [number, number][]) => c.map(([lon, lat]) => ({ lat, lon }));
const overpass = {
  elements: [
    {
      type: "relation",
      id: 1,
      tags: { name: "Bairro Exemplo", admin_level: "10" },
      members: [
        {
          type: "way",
          role: "outer",
          geometry: pts([
            [-51.0, -29.95],
            [-50.99, -29.95],
            [-50.99, -29.94],
          ]),
        },
        {
          type: "way",
          role: "outer",
          geometry: pts([
            [-50.99, -29.94],
            [-51.0, -29.94],
            [-51.0, -29.95],
          ]),
        },
      ],
    },
    { type: "node", id: 2, tags: { name: "Vila Só Ponto", place: "neighbourhood" } },
    {
      type: "way",
      id: 3,
      tags: { name: "Contorno Aberto", place: "suburb" },
      geometry: pts([
        [-50.98, -29.95],
        [-50.97, -29.95],
      ]),
    },
  ],
};

describe("bairros do OpenStreetMap", () => {
  afterAll(() => prisma.$disconnect());

  it("monta a consulta para o município e separa contornos de pontos", () => {
    expect(overpassQuery()).toContain('["name"="Gravataí"]');
    const r = parseOverpass(overpass);
    expect(r.areas.map((a) => a.name)).toEqual(["Bairro Exemplo", "Contorno Aberto"]);
    expect(r.pointsOnly).toEqual(["Vila Só Ponto"]);
    // Município, distrito e condomínio marcados no OSM não viram bairro.
    const other = parseOverpass({
      elements: [
        {
          type: "relation",
          id: 9,
          tags: { name: "Gravataí", admin_level: "8", boundary: "administrative" },
        },
        {
          type: "relation",
          id: 10,
          tags: { name: "Morungava", admin_level: "9", boundary: "administrative" },
        },
        {
          type: "way",
          id: 11,
          tags: { name: "Paseo Centralle", place: "neighbourhood", landuse: "residential" },
        },
        { type: "way", id: 12, tags: { name: "Condomínio Jardins", place: "neighbourhood" } },
      ],
    });
    expect(other.areas).toEqual([]);
    expect(other.excluded).toEqual([
      "Gravataí",
      "Morungava",
      "Paseo Centralle",
      "Condomínio Jardins",
    ]);
  });

  it("junta os trechos em polígono, descarta o aberto e gera arquivo aceito pelo importador", async () => {
    const { collection, failed } = await buildFeatureCollection(
      prisma,
      parseOverpass(overpass).areas,
    );
    expect(failed).toEqual(["Contorno Aberto"]);
    expect(collection.features).toHaveLength(1);
    const parsed = parseNeighborhoods(collection, { ibgeCode: "4309209" });
    expect(parsed.nameField).toBe("nome");
    expect(parsed.features.map((f) => f.name)).toEqual(["Bairro Exemplo"]);
    expect(parsed.features[0]!.geometry?.type).toBe("MultiPolygon");
  });
});
