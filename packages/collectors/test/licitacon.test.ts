import { strToU8, zipSync } from "fflate";
import { describe, expect, it } from "vitest";
import {
  decodeText,
  discoverOrgaos,
  licitaconContratosCollector,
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

// Cabeçalhos reais dos arquivos de contratos (conferidos no VPS); dados fictícios.
const CONTRATO_HEADER =
  "\uFEFFCD_ORGAO,NM_ORGAO,NR_LICITACAO,ANO_LICITACAO,CD_TIPO_MODALIDADE,NR_CONTRATO,ANO_CONTRATO,TP_INSTRUMENTO,NR_PROCESSO,ANO_PROCESSO,TP_DOCUMENTO,NR_DOCUMENTO,DT_INICIO_VIGENCIA,DT_FINAL_VIGENCIA,VL_CONTRATO,DT_ASSINATURA,BL_GARANTIA,NR_DIAS_PRAZO,DS_OBJETO,NR_CONTRATO_ORIGINAL,BL_INICIO_DEPENDE_OI,DS_JUSTIFICATIVA,CNPJ_CONSORCIO,CNPJ_ORGAO_GERENCIADOR,BL_GERA_DESPESA,DS_OBSERVACAO,BL_COVID19,LINK_LICITACON_CIDADAO";
const PESSOAS_HEADER =
  "\uFEFFCD_ORGAO,TP_DOCUMENTO,NR_DOCUMENTO,TP_PESSOA,NM_PESSOA,DS_OBJETO_SOCIAL,NR_INSCRICAO_ESTADUAL,NR_INSCRICAO_MUNICIPAL,CD_TIPO_CONSELHO_PROFISSIONAL,NR_CONSELHO_PROFISSIONAL,SG_UF_CONSELHO_PROFISSIONAL,DS_EMAIL,DS_PAGINA_INTERNET,SG_UF,CD_MUNICIPIO_IBGE,LOGRADOURO,NR_ENDERECO,COMPLEMENTO,BAIRRO,CEP,TELEFONE";
const ALTERACAO_HEADER =
  "\uFEFFCD_ORGAO,NR_LICITACAO,ANO_LICITACAO,CD_TIPO_MODALIDADE,NR_CONTRATO,ANO_CONTRATO,TP_INSTRUMENTO,SQ_EVENTO,CD_TIPO_OPERACAO,DS_OUTRA_OPERACAO,NR_DIAS_NOVO_PRAZO,VL_ACRESCIMO,VL_REDUCAO,PC_ACRESCIMO,PC_REDUCAO,TP_REGIME_EXECUCAO_NOVO,TP_FORNECIMENTO_NOVO,DS_JUSTIFICATIVA,TP_DOCUMENTO_ANTERIOR,NR_DOCUMENTO_ANTERIOR,TP_DOCUMENTO_NOVO,NR_DOCUMENTO_NOVO";

const CONTRATOS_ZIP = zipSync({
  "contrato.csv": strToU8(
    [
      CONTRATO_HEADER,
      '99901,PM DE GRAVATAÍ,12,2025,PRE,40,2025,C,345,2025,J,00000000000191,01/04/2025,31/03/2026,"12.000,00",28/03/2025,N,365,"Fornecimento fictício, com vírgula",,N,,,,S,,N,https://portal.tce.rs.gov.br/licitacon-cidadao/contrato/teste',
      '99901,PM DE GRAVATAÍ,3,2025,PRD,7,2025,C,,,F,12345678901,01/05/2025,30/06/2025,"500,00",01/05/2025,N,60,Serviço fictício,,N,,,,S,,N,',
      '99901,PM DE GRAVATAÍ,1,2019,CNV,1,2019,C,,,J,00000000000191,,,"1,00",,N,,Antigo,,N,,,,S,,N,',
    ].join("\r\n"),
  ),
  "pessoas.csv": strToU8(
    [
      PESSOAS_HEADER,
      "99901,J,00000000000191,J,EMPRESA FICTÍCIA LTDA,,,,,,,contato@exemplo.test,,RS,4309209,Rua Fictícia,1,,Centro,94000000,51999999999",
      "99901,F,12345678901,F,PESSOA FICTÍCIA,,,,,,,pessoa@exemplo.test,,RS,4309209,Rua Fictícia,2,,Centro,94000000,51988888888",
    ].join("\r\n"),
  ),
  "alteracao.csv": strToU8(
    [
      ALTERACAO_HEADER,
      '99901,12,2025,PRE,40,2025,C,1,PRZ,,180,"1.200,00",,10,,,,Justificativa fictícia,,,,',
    ].join("\r\n"),
  ),
});

describe("LicitaCon: contratos", () => {
  it("lê contrato, contratado e aditivos, sem guardar CPF, endereço ou telefone", async () => {
    const ckan = {
      success: true,
      result: {
        results: [
          {
            name: "contratos-pm-de-gravatai",
            title: "Contratos PM DE GRAVATAÍ",
            resources: [
              { url: "https://dados.tce.rs.gov.br/dados/licitacon/contrato/orgao/99901.csv.zip" },
            ],
          },
          {
            name: "licitacoes-pm-de-gravatai",
            title: "Licitações PM DE GRAVATAÍ",
            resources: [
              { url: "https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/99901.csv.zip" },
            ],
          },
        ],
      },
    };
    const visited: string[] = [];
    const fetch = async (url: string) => {
      visited.push(url);
      if (url.includes("package_search")) return new Response(JSON.stringify(ckan));
      if (url.endsWith("/contrato/orgao/99901.csv.zip")) return new Response(CONTRATOS_ZIP);
      return new Response("", { status: 404 });
    };
    const r = await licitaconContratosCollector.run({
      fetch,
      config: {},
      now: () => new Date("2026-12-02T12:00:00Z"),
    });
    expect(visited.some((u) => u.includes("/licitacao/orgao/"))).toBe(false);
    expect(r.records.map((x) => x.externalId)).toEqual([
      "licitacon:99901:2025:PRE:12:C:40/2025",
      "licitacon:99901:2025:PRD:3:C:7/2025",
    ]);
    const [a, b] = r.records;
    expect(a!.url).toBe("https://portal.tce.rs.gov.br/licitacon-cidadao/contrato/teste");
    expect(b!.url).toBe("https://dados.tce.rs.gov.br/dataset/contratos-pm-de-gravatai");
    expect(a!.data.row.VL_CONTRATO).toBe("12.000,00");
    expect(a!.data.row.DS_OBJETO).toBe("Fornecimento fictício, com vírgula");
    expect(a!.data.contratado).toEqual({ nome: "EMPRESA FICTÍCIA LTDA", tipoPessoa: "J" });
    expect(a!.data.alteracoes).toEqual([
      {
        sq: "1",
        operacao: "PRZ",
        outraOperacao: "",
        diasNovoPrazo: "180",
        acrescimo: "1.200,00",
        reducao: "",
      },
    ]);
    expect(b!.data.row.NR_DOCUMENTO).toBe("***.456.789-**");
    const json = JSON.stringify(r.records);
    for (const secret of ["12345678901", "51999999999", "contato@exemplo.test", "Rua Fictícia"])
      expect(json).not.toContain(secret);
  });
});
