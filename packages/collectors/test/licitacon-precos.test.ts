import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import { licitaconLicitacoesCollector } from "../src/licitacon";
import { licitaconPrecosCollector } from "../src/licitacon-precos";

// Cabeçalhos reais (item.csv e licitacao.csv conferidos no arquivo do órgão 49100 em 03/12/2026, recortados
// nas colunas usadas); dados fictícios.
const ITEM_HEADER =
  "﻿CD_ORGAO,NR_LICITACAO,ANO_LICITACAO,CD_TIPO_MODALIDADE,NR_LOTE,NR_ITEM,NR_ITEM_ORIGINAL,DS_ITEM,QT_ITENS,SG_UNIDADE_MEDIDA,VL_UNITARIO_ESTIMADO,VL_TOTAL_ESTIMADO,DT_REF_VALOR_ESTIMADO,PC_BDI_ESTIMADO,PC_ENCARGOS_SOCIAIS_ESTIMADO,CD_FONTE_REFERENCIA,DS_FONTE_REFERENCIA,TP_RESULTADO_ITEM,VL_UNITARIO_HOMOLOGADO,VL_TOTAL_HOMOLOGADO,PC_BDI_HOMOLOGADO,PC_ENCARGOS_SOCIAIS_HOMOLOGADO,TP_ORCAMENTO,CD_TIPO_FAMILIA,CD_TIPO_SUBFAMILIA,TP_DOCUMENTO,NR_DOCUMENTO,TP_DOCUMENTO,NR_DOCUMENTO,TP_BENEFICIO_MICRO_EPP,PC_TX_ESTIMADA,PC_TX_HOMOLOGADA,BL_COVID19";
const item = (
  orgao: string,
  nr: string,
  ano: string,
  desc: string,
  un: string,
  homologado: string,
  opts: { result?: string; bdi?: string; item?: string; doc?: string } = {},
) =>
  `${orgao},${nr},${ano},PRE,1,${opts.item ?? "1"},1,"${desc}",100.00,${un},10.00,1000.00,2025-01-10,${opts.bdi ?? ""},,COMPOSICAO_PROPRIA,COMPOSICAO_PROPRIA,${opts.result ?? "A"},${homologado},,${opts.bdi ?? ""},,,,,${opts.doc ? "F" : ""},${opts.doc ?? ""},,,,,,N`;

const LIC_HEADER =
  "﻿CD_ORGAO,NM_ORGAO,NR_LICITACAO,ANO_LICITACAO,CD_TIPO_MODALIDADE,NR_PROCESSO,ANO_PROCESSO,DS_OBJETO,VL_LICITACAO,VL_HOMOLOGADO,LINK_LICITACON_CIDADAO";
const lic = (orgao: string, nome: string, nr: string, ano: string, link = "") =>
  `${orgao},${nome},${nr},${ano},PRE,${nr},${ano},Compra fictícia,1000.00,900.00,${link}`;

// Órgão de Gravataí (99901): um item comparável, um de obra (BDI) e um deserto.
const GRAVATAI_ZIP = zipSync({
  "licitacao.csv": strToU8([LIC_HEADER, lic("99901", "PM DE GRAVATAÍ", "7", "2025")].join("\r\n")),
  "item.csv": strToU8(
    [
      ITEM_HEADER,
      item("99901", "7", "2025", "Açúcar mascavo (conforme termo de referência).", "KG", "15.00", {
        doc: "12345678901",
      }),
      item("99901", "7", "2025", "Pavimentação de via com concreto", "M2", "90.00", {
        bdi: "20.95",
        item: "2",
      }),
      item("99901", "7", "2025", "Caneta esferográfica azul", "UN", "", { result: "D", item: "3" }),
    ].join("\r\n"),
  ),
});

// Consolidado estadual 2025: cinco compras do mesmo item em quatro órgãos, uma da própria Gravataí
// (ignorada), uma deserta (ignorada) e uma de outro item.
const CONSOLIDADO_2025 = zipSync({
  "documento_lic.csv": strToU8("CD_ORGAO,NR_LICITACAO\n"),
  "item.csv": strToU8(
    [
      ITEM_HEADER,
      item("100", "1", "2025", "AÇÚCAR MASCAVO", "Kg", "10.00"),
      item("100", "2", "2025", "Açúcar mascavo.", "kg", "11.00"),
      item("200", "5", "2025", "Acucar mascavo", "KG", "12.00"),
      item("300", "9", "2025", "Açúcar mascavo", "KG", "10.00"),
      item("400", "3", "2025", "Açúcar mascavo", "KG", "9.00"),
      item("400", "4", "2025", "Açúcar mascavo", "KG", "1.00", { result: "D" }),
      item("99901", "7", "2025", "Açúcar mascavo", "KG", "15.00"),
      item("500", "1", "2025", "Açúcar cristal", "KG", "5.00"),
    ].join("\r\n"),
  ),
  "licitacao.csv": strToU8(
    [
      LIC_HEADER,
      lic("100", "PM DE CANOAS", "1", "2025", "https://portal.tce.rs.gov.br/licitacon-cidadao/x/1"),
      lic("200", "PM DE ESTEIO", "5", "2025", "javascript:alert(1)"),
    ].join("\r\n"),
  ),
});

/** Servidor fictício com suporte a Range (sufixo e intervalo), como o dados.tce.rs.gov.br. */
function serve(files: Record<string, Uint8Array>) {
  const calls: { url: string; range: string | null }[] = [];
  const fetch = async (url: string, init?: RequestInit) => {
    const range = new Headers(init?.headers).get("range");
    calls.push({ url, range });
    if (url.includes("package_search")) {
      return new Response(
        JSON.stringify({
          success: true,
          result: {
            results: [
              {
                name: "licitacoes-pm-de-gravatai",
                title: "Licitações PM DE GRAVATAÍ",
                resources: [
                  {
                    url: "https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/99901.csv.zip",
                  },
                ],
              },
            ],
          },
        }),
      );
    }
    const body = Object.entries(files).find(([k]) => url.endsWith(k))?.[1];
    if (!body) return new Response("", { status: 404 });
    if (!range) return new Response(body);
    const m = /bytes=(\d*)-(\d*)/.exec(range)!;
    const start = m[1] ? Number(m[1]) : Math.max(0, body.length - Number(m[2]));
    const end = m[1] && m[2] ? Number(m[2]) : body.length - 1;
    return new Response(body.slice(start, end + 1), {
      status: 206,
      headers: { "Content-Range": `bytes ${start}-${end}/${body.length}` },
    });
  };
  return { fetch, calls };
}

describe("LicitaCon: itens e referência de preço", () => {
  it("traz os itens da licitação, sem documento do vencedor", async () => {
    const { fetch } = serve({ "/orgao/99901.csv.zip": GRAVATAI_ZIP });
    const r = await licitaconLicitacoesCollector.run({
      fetch,
      config: {},
      now: () => new Date("2026-12-02T12:00:00Z"),
    });
    const itens = r.records[0]!.data.itens!;
    expect(itens).toHaveLength(3);
    expect(itens[0]).toMatchObject({
      lote: "1",
      item: "1",
      descricao: "Açúcar mascavo (conforme termo de referência).",
      unidade: "KG",
      homologado: "15.00",
      resultado: "A",
    });
    expect(JSON.stringify(r.records)).not.toContain("12345678901");
  });

  it("monta a referência com outros órgãos, lendo só item.csv e licitacao.csv do consolidado", async () => {
    const { fetch, calls } = serve({
      "/orgao/99901.csv.zip": GRAVATAI_ZIP,
      "/ano/2025.csv.zip": CONSOLIDADO_2025,
    });
    const r = await licitaconPrecosCollector.run({
      fetch,
      config: { anos: [2025] },
      now: () => new Date("2026-12-02T12:00:00Z"),
    });
    // 2024 não existe no servidor fictício: aviso, sem derrubar a coleta.
    expect(r.warnings?.[0]).toMatch(/Consolidado 2024 não lido/);
    expect(r.records).toHaveLength(1);
    const ref = r.records[0]!;
    expect(ref.url).toBe("https://dados.tce.rs.gov.br/dataset/licitacoes-consolidado-2025");
    expect(ref.externalId).toMatch(/^licitacon-preco:2025:[0-9a-f]{20}$/);
    expect(ref.data.priceKey).toBe("acucar mascavo|KG");
    expect(ref.data.sourceYears).toEqual([2025]);
    expect(ref.data.samples.map((s) => [s.agencyCode, s.unitPrice])).toEqual([
      ["100", 10],
      ["100", 11],
      ["200", 12],
      ["300", 10],
      ["400", 9],
    ]);
    const canoas = ref.data.samples[0]!;
    expect(canoas).toMatchObject({
      agencyName: "PM DE CANOAS",
      procurement: "PRE 1/2025",
      url: "https://portal.tce.rs.gov.br/licitacon-cidadao/x/1",
      quantity: 100,
    });
    // Link que não é https não é guardado.
    expect(ref.data.samples[2]!.url).toBeNull();
    // Nenhum download inteiro do consolidado: só pedaços (Range).
    const consolidated = calls.filter((c) => c.url.endsWith("/ano/2025.csv.zip"));
    expect(consolidated.every((c) => c.range)).toBe(true);
  });

  it("falha com mensagem clara quando o servidor não aceita leitura parcial", async () => {
    const { fetch } = serve({ "/orgao/99901.csv.zip": GRAVATAI_ZIP });
    const noRange = async (url: string, init?: RequestInit) =>
      url.includes("/ano/") ? new Response(CONSOLIDADO_2025) : fetch(url, init);
    await expect(
      licitaconPrecosCollector.run({
        fetch: noRange,
        config: { anos: [2025] },
        now: () => new Date("2026-12-02T12:00:00Z"),
      }),
    ).rejects.toThrow(/nenhum consolidado lido.*não aceitou leitura parcial \(HTTP 200\)/);
  });
});
