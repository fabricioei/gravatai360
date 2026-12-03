import { describe, expect, it } from "vitest";
import { bearerMatches, processBatch } from "@/lib/openbot-inbox";

const TOKEN = "a".repeat(64);
const now = new Date("2026-12-03T15:00:00-03:00");
// Item FICTÍCIO, só para testar o fluxo.
const good = {
  id: "prefeitura:aviso:1",
  tipo: "nota",
  assunto: "prefeitura",
  titulo: "Prefeitura abre inscrições para curso gratuito",
  resumo:
    "As inscrições vão até sexta e podem ser feitas pela internet, segundo o aviso oficial publicado.",
  data: "2026-12-01",
  fonte: { url: "https://www.exemplo.gov.br/aviso/1", nome: "Prefeitura", tipo: "oficial" },
  trechos: ["Estão abertas as inscrições para o curso, até sexta-feira, no site."],
};

describe("token do OpenBot", () => {
  it("só aceita o Bearer certo e token longo", () => {
    expect(bearerMatches(`Bearer ${TOKEN}`, TOKEN)).toBe(true);
    expect(bearerMatches(`Bearer ${TOKEN}x`, TOKEN)).toBe(false);
    expect(bearerMatches(TOKEN, TOKEN)).toBe(false);
    expect(bearerMatches(null, TOKEN)).toBe(false);
    expect(bearerMatches("Bearer curto", "curto")).toBe(false);
    expect(bearerMatches(`Bearer ${TOKEN}`, undefined)).toBe(false);
  });
});

describe("lote do OpenBot", () => {
  const received: string[] = [];
  const deps = (room = 10) => ({
    room,
    now,
    receive: async (_agent: string, item: { externalId: string }) => {
      received.push(item.externalId);
      return "recebido" as const;
    },
  });

  it("recusa lote fora do formato", async () => {
    const r = await processBatch({ formato: "x", agente: "prefeitura", itens: [] }, deps());
    expect(r.ok).toBe(false);
  });

  it("aceita item bom, recusa item ruim e repetido, sem derrubar o lote", async () => {
    const r = await processBatch(
      {
        formato: "g360.openbot/v1",
        agente: "prefeitura",
        itens: [
          good,
          good,
          { ...good, id: "sem-fonte", fonte: { ...good.fonte, url: "http://x.gov.br/a" } },
          { id: "lixo" },
        ],
      },
      deps(),
    );
    if (!r.ok) throw new Error(r.problems.join());
    expect(r.response.resultados.map((x) => x.situacao)).toEqual([
      "recebido",
      "recusado",
      "recusado",
      "recusado",
    ]);
    expect(r.response.resultados[3]!.id).toBe("lixo");
    expect(received).toContain("prefeitura:aviso:1");
  });

  it("recusa o excedente quando a fila está cheia", async () => {
    const r = await processBatch(
      {
        formato: "g360.openbot/v1",
        agente: "prefeitura",
        itens: [
          good,
          { ...good, id: "b", fonte: { ...good.fonte, url: "https://www.exemplo.gov.br/2" } },
        ],
      },
      deps(1),
    );
    if (!r.ok) throw new Error();
    expect(r.response.resultados.map((x) => x.situacao)).toEqual(["recebido", "recusado"]);
  });
});
