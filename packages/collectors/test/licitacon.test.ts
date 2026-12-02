import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  decodeText,
  discoverOrgaos,
  licitaconLicitacoesCollector,
  parseTable,
  splitLine,
} from "../src/licitacon";

// Registros fictícios no formato do leiaute LicitaCon 1.4 (colunas da tabela LICITACAO).
const HEADER =
  "CD_ORGAO|NR_LICITACAO|ANO_LICITACAO|CD_TIPO_MODALIDADE|NR_PROCESSO|ANO_PROCESSO|DS_OBJETO|VL_LICITACAO|VL_HOMOLOGADO|DT_ABERTURA|CD_TIPO_FASE_ATUAL|TP_RESULTADO_GLOBAL|TP_DOCUMENTO_VENCEDOR|NR_DOCUMENTO_VENCEDOR";
const ROWS = [
  "99901|12|2025|PRE|345|2025|Aquisição fictícia de merenda|1000,00|950,50|10/03/2025|ADH|A|J|00000000000191",
  "99901|3|2025|PRD|||Serviço fictício contratado de pessoa física|500,00|500,00||PUB||F|12345678901",
  "99901|1|2019|CNV|||Compra antiga fictícia|10,00||||||",
];

const latin1 = (s: string) => Uint8Array.from([...s].map((c) => c.charCodeAt(0)));

function zip(text: Uint8Array) {
  return zipSync({
    "PESSOAS.csv": strToU8("CD_ORGAO|TP_DOCUMENTO|NR_DOCUMENTO\n"),
    "LICITACAO.csv": text,
    "DOCUMENTO_LICITACAO.csv": strToU8("CD_ORGAO|NR_LICITACAO\n"),
  });
}

const CKAN = {
  success: true,
  result: {
    results: [
      {
        name: "licitacoes-pm-de-gravatai",
        title: "Licitações PM DE GRAVATAÍ",
        resources: [
          { url: "https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/99901.csv.zip" },
        ],
      },
      {
        name: "contratos-pm-de-gravatai",
        title: "Contratos PM DE GRAVATAÍ",
        resources: [
          { url: "https://dados.tce.rs.gov.br/dados/licitacon/contrato/orgao/99901.csv.zip" },
        ],
      },
      {
        name: "licitacoes-pm-de-canoas",
        title: "Licitações PM DE CANOAS",
        resources: [
          { url: "https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/44500.csv.zip" },
        ],
      },
    ],
  },
};

function fakeFetch(body: Uint8Array) {
  const visited: string[] = [];
  const fetch = async (url: string) => {
    visited.push(url);
    if (url.includes("/api/3/action/package_search")) return new Response(JSON.stringify(CKAN));
    if (url.endsWith("/orgao/99901.csv.zip")) return new Response(body);
    return new Response("", { status: 404 });
  };
  return { fetch, visited };
}

describe("LicitaCon (TCE-RS)", () => {
  it("lê CSV com aspas e detecta o separador pelo cabeçalho", () => {
    expect(splitLine('"a;b";c;"d ""x"""', ";")).toEqual(["a;b", "c", 'd "x"']);
    const rows = parseTable(
      'linha de controle\n"NR_LICITACAO";"DS_OBJETO"\n"1";"Obra; ponte"\n',
      "NR_LICITACAO",
    );
    expect(rows).toEqual([{ NR_LICITACAO: "1", DS_OBJETO: "Obra; ponte" }]);
  });

  it("aceita arquivo em ANSI (Windows-1252)", () => {
    expect(decodeText(latin1("Aquisição"))).toBe("Aquisição");
    expect(decodeText(strToU8("﻿Aquisição"))).toBe("Aquisição");
  });

  it("acha só os órgãos de Gravataí no catálogo", async () => {
    const { fetch } = fakeFetch(new Uint8Array());
    const orgaos = await discoverOrgaos(fetch);
    expect(orgaos).toEqual([
      {
        code: "99901",
        name: "PM DE GRAVATAÍ",
        datasetUrl: "https://dados.tce.rs.gov.br/dataset/licitacoes-pm-de-gravatai",
        zipUrl: "https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/99901.csv.zip",
      },
    ]);
  });

  it("coleta licitações recentes, com CPF mascarado e link para o conjunto oficial", async () => {
    const { fetch, visited } = fakeFetch(zip(latin1([HEADER, ...ROWS].join("\r\n"))));
    const r = await licitaconLicitacoesCollector.run({
      fetch,
      config: {},
      now: () => new Date("2026-12-02T12:00:00Z"),
    });
    expect(visited.some((u) => u.includes("44500"))).toBe(false);
    expect(r.records.map((x) => x.externalId)).toEqual([
      "licitacon:99901:2025:PRE:12",
      "licitacon:99901:2025:PRD:3",
    ]);
    const [a, b] = r.records;
    expect(a!.url).toBe("https://dados.tce.rs.gov.br/dataset/licitacoes-pm-de-gravatai");
    expect(a!.data.row.DS_OBJETO).toBe("Aquisição fictícia de merenda");
    expect(a!.data.row.NR_DOCUMENTO_VENCEDOR).toBe("00000000000191");
    expect(b!.data.row.NR_DOCUMENTO_VENCEDOR).toBe("***.456.789-**");
    expect(JSON.stringify(r.records)).not.toContain("12345678901");
  });

  it("explica quando a tabela não tem o cabeçalho esperado", async () => {
    const { fetch } = fakeFetch(zipSync({ "LICITACAO.csv": strToU8("A|B\n1|2\n") }));
    await expect(licitaconLicitacoesCollector.run({ fetch, config: {} })).rejects.toThrow(
      /NR_LICITACAO não encontrada em LICITACAO\.csv; primeira linha: A\|B$/,
    );
  });

  it("explica quando o ZIP não tem a tabela LICITACAO", async () => {
    const { fetch } = fakeFetch(zipSync({ "OUTRO.csv": strToU8("x") }));
    await expect(licitaconLicitacoesCollector.run({ fetch, config: {} })).rejects.toThrow(
      /tabela LICITACAO não encontrada.*OUTRO\.csv/,
    );
  });
});
