/**
 * Licitações e contratos FICTÍCIOS para os testes E2E, no formato do manual do PNCP.
 * Só roda contra um banco cujo nome termina em "_test" — nunca em desenvolvimento ou produção.
 * Passa pelo mesmo caminho de projeção usado pelo coletor.
 */
import { readFileSync } from "node:fs";
import { parseIptuRule } from "@g360/shared";
import { createPrismaClient } from "../src/client";
import { projectPncpDocument } from "../src/pncp-projection";
import { projectLicitaconContrato, projectLicitaconDocument } from "../src/licitacon-projection";
import { projectPriceReference } from "../src/price-projection";

const url = process.env.DATABASE_URL ?? "";
const dbName = new URL(url).pathname.replace(/^\//, "");
if (!dbName.endsWith("_test")) {
  console.error(`Recusado: "${dbName}" não é um banco de testes (_test).`);
  process.exit(1);
}

const prisma = createPrismaClient(url);
const API = "https://example.org/e2e/pncp";
const m = await prisma.municipality.findUniqueOrThrow({ where: { slug: "gravatai" } });
const source = await prisma.publicSource.findUniqueOrThrow({ where: { slug: "pncp" } });

await prisma.contract.deleteMany({ where: { municipalityId: m.id } });
await prisma.procurement.deleteMany({ where: { municipalityId: m.id } });
await prisma.supplier.deleteMany({ where: { name: { startsWith: "E2E " } } });

const unidade = { codigoIbge: 4309209, nomeUnidade: "Secretaria Fictícia de Testes" };
const orgao = { cnpj: "00000000000191", razaosocial: "MUNICÍPIO FICTÍCIO" };
const docs = [
  {
    externalId: "contratacao:E2E-PREGAO-1",
    data: {
      numeroControlePNCP: "E2E-PREGAO-1",
      processo: "E2E-100/2026",
      modalidadeId: 6,
      situacaoCompraNome: "Divulgada no PNCP",
      objetoCompra: "Aquisição fictícia de lâmpadas LED para praças (teste)",
      valorTotalEstimado: 100000,
      valorTotalHomologado: 110000,
      dataPublicacaoPncp: "2026-03-10T10:00:00",
      orgaoEntidade: orgao,
      unidadeOrgao: unidade,
    },
  },
  {
    externalId: "contratacao:E2E-DISPENSA-1",
    data: {
      numeroControlePNCP: "E2E-DISPENSA-1",
      processo: "E2E-200/2026",
      modalidadeId: 8,
      objetoCompra: "Contratação fictícia de manutenção de bebedouros (teste)",
      valorTotalEstimado: 8000,
      dataPublicacaoPncp: "2025-08-01T09:00:00",
      orgaoEntidade: orgao,
      unidadeOrgao: unidade,
    },
  },
  {
    externalId: "contrato:E2E-CONTRATO-1",
    data: {
      numeroControlePNCP: "E2E-CONTRATO-1",
      numeroControlePNCPCompra: "E2E-PREGAO-1",
      numeroContratoEmpenho: "E2E-55/2026",
      objetoContrato: "Fornecimento fictício de lâmpadas LED (teste)",
      niFornecedor: "00000000000272",
      nomeRazaoSocialFornecedor: "E2E Iluminação Fictícia Ltda",
      valorInicial: 100000,
      valorGlobal: 130000,
      dataAssinatura: "2026-03-20",
      dataVigenciaInicio: "2026-03-20",
      dataVigenciaFim: "2026-06-30",
      unidadeOrgao: unidade,
    },
  },
  {
    externalId: "contrato:E2E-CONTRATO-2",
    data: {
      numeroControlePNCP: "E2E-CONTRATO-2",
      numeroControlePNCPCompra: "E2E-DISPENSA-1",
      numeroContratoEmpenho: "E2E-56/2025",
      objetoContrato: "Manutenção fictícia de bebedouros (teste)",
      categoriaProcesso: { Id: 9, Nome: "Serviços de Engenharia" },
      niFornecedor: "***.456.789-**",
      nomeRazaoSocialFornecedor: "E2E Pessoa Fictícia",
      valorGlobal: 8000,
      dataAssinatura: "2025-08-05",
      dataVigenciaFim: "2099-12-31",
      unidadeOrgao: unidade,
    },
  },
];
for (const d of docs) {
  const r = await projectPncpDocument(prisma, {
    municipalityId: m.id,
    sourceId: source.id,
    url: API,
    ...d,
  });
  if (r.outcome === "skipped") throw new Error(r.issue);
}
// LicitaCon (TCE-RS) fictício, no formato do leiaute: uma licitação e um contrato com aditivo.
const tce = await prisma.publicSource.findUniqueOrThrow({ where: { slug: "tce-rs" } });
const orgaoTce = { code: "99901", name: "PM DE GRAVATAÍ" };
const licRow = {
  CD_ORGAO: "99901",
  NR_LICITACAO: "900",
  ANO_LICITACAO: "2026",
  CD_TIPO_MODALIDADE: "CCE",
  NR_PROCESSO: "E2E-900",
  ANO_PROCESSO: "2026",
  DS_OBJETO: "Reforma fictícia de escola infantil (teste TCE-RS)",
  VL_LICITACAO: "20.000,00",
  VL_HOMOLOGADO: "20.000,00",
  DT_ABERTURA: "15/04/2026",
  CD_TIPO_FASE_ATUAL: "ADH",
  TP_RESULTADO_GLOBAL: "A",
};
const lic = await projectLicitaconDocument(prisma, {
  municipalityId: m.id,
  sourceId: tce.id,
  externalId: "licitacon:99901:2026:CCE:900",
  url: "https://example.org/e2e/tce-rs/licitacoes",
  data: {
    orgao: orgaoTce,
    row: licRow,
    // Itens fictícios: o 1º fica acima da referência; o 2º, dentro; o 3º é de obra (sem comparação).
    itens: [
      ["1", "Tinta acrílica fosca branca 18 litros (teste)", "LATA", "40.00", "560.00", ""],
      ["2", "Massa corrida PVA 25 kg (teste)", "UN", "20.00", "95.00", ""],
      ["3", "Execução de reforma da cobertura (teste)", "M2", "300.00", "48.00", "22.50"],
    ].map(([n, d, u, q, v, bdi]) => ({
      lote: "1",
      item: n!,
      descricao: d!,
      quantidade: q!,
      unidade: u!,
      estimado: v!,
      homologado: v!,
      resultado: "A",
      bdiEstimado: "",
      bdiHomologado: bdi!,
    })),
  },
});
if (lic.outcome === "skipped") throw new Error(lic.issue);
// Referências fictícias (formato do coletor tcers.licitacon.precos), com compras de outros órgãos.
const refSample = (code: string, name: string, price: number) => ({
  agencyCode: code,
  agencyName: name,
  year: 2026,
  procurement: `PCE ${code}/2026`,
  unitPrice: price,
  quantity: 30,
  url: `https://example.org/e2e/licitacon-cidadao/${code}`,
});
for (const [key, desc, unit, prices] of [
  [
    "tinta acrilica fosca branca 18 litros teste|LATA",
    "Tinta acrílica fosca branca 18 litros",
    "LATA",
    [380, 395, 400, 410, 420],
  ],
  ["massa corrida pva 25 kg teste|UN", "Massa corrida PVA 25 kg", "UN", [88, 90, 92, 96, 100]],
] as const) {
  const ref = await projectPriceReference(prisma, {
    municipalityId: m.id,
    sourceId: tce.id,
    externalId: `licitacon-preco:2026:e2e-${unit}`,
    url: "https://example.org/e2e/tce-rs/consolidado-2026",
    data: {
      priceKey: key,
      year: 2026,
      description: desc,
      unit,
      samples: prices.map((p, i) => refSample(`E2E${i + 1}`, `PM FICTÍCIA ${i + 1}`, p)),
      sourceYears: [2025, 2026],
      method: "licitacon-mediana-v1",
    },
  });
  if (ref.outcome === "skipped") throw new Error(ref.issue);
}
const con = await projectLicitaconContrato(prisma, {
  municipalityId: m.id,
  sourceId: tce.id,
  externalId: "licitacon:99901:2026:CCE:900:C:31/2026",
  url: "https://example.org/e2e/tce-rs/contrato",
  data: {
    orgao: orgaoTce,
    row: {
      ...licRow,
      NR_CONTRATO: "31",
      ANO_CONTRATO: "2026",
      TP_INSTRUMENTO: "C",
      TP_DOCUMENTO: "J",
      NR_DOCUMENTO: "00000000000353",
      DT_INICIO_VIGENCIA: "01/05/2026",
      DT_FINAL_VIGENCIA: "31/12/2099",
      VL_CONTRATO: "20.000,00",
      DT_ASSINATURA: "30/04/2026",
    },
    contratado: { nome: "E2E Construtora Fictícia Ltda", tipoPessoa: "J" },
    alteracoes: [
      {
        sq: "1",
        operacao: "PRZ",
        outraOperacao: "",
        diasNovoPrazo: "90",
        acrescimo: "2.000,00",
        reducao: "",
      },
    ],
  },
});
if (con.outcome === "skipped") throw new Error(con.issue);

// Contrato fictício da Câmara, com o nome de órgão como o TCE-RS escreve, para o filtro por órgão
// e para o resumo de contratações na página dos vereadores. Vigência já encerrada.
await prisma.contract.create({
  data: {
    municipalityId: m.id,
    sourceId: tce.id,
    externalId: "e2e:camara:7/2025",
    number: "E2E-CM-7/2025",
    object: "Serviço fictício de transmissão das sessões (teste Câmara)",
    agency: "CM DE GRAVATAÍ",
    value: "5000.00",
    signedAt: new Date("2025-02-10T00:00:00Z"),
    startsAt: new Date("2025-02-10T00:00:00Z"),
    endsAt: new Date("2025-12-31T00:00:00Z"),
    sourceUrl: "https://example.org/e2e/tce-rs/contrato-camara",
    contentHash: "e2e-camara-7-2025",
    editorial: "VALIDATED",
    origin: "AUTOMATED",
  },
});

// RREO fictício no formato real das linhas do SICONFI (Anexo 01 receitas, Anexo 02 despesas por função).
const siconfi = await prisma.publicSource.findUniqueOrThrow({ where: { slug: "siconfi" } });
await prisma.sourceDocument.deleteMany({ where: { sourceId: siconfi.id } });
const REV_COLS = ["PREVISÃO INICIAL", "PREVISÃO ATUALIZADA (a)", "Até o Bimestre (c)", "% (c/a)"];
const revenue = (exercicio: number, scale: number) =>
  (
    [
      [
        "ReceitasExcetoIntraOrcamentarias",
        "RECEITAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)",
        [1000.5, 1200, 400.25, 33.35],
      ],
      ["ReceitasCorrentes", "RECEITAS CORRENTES", [900, 1000, 350, 35]],
      ["Impostos", "Impostos", [300, 300, 120, 40]],
    ] as const
  ).flatMap(([cod, conta, values]) =>
    REV_COLS.map((coluna, i) => ({
      exercicio,
      periodo: 2,
      cod_ibge: 4309209,
      anexo: "RREO-Anexo 01",
      rotulo: "Padrão",
      coluna,
      cod_conta: cod,
      conta,
      valor: i === 3 ? values[i] : Math.round(values[i]! * scale * 100) / 100,
    })),
  );
const ROT02 = "Total das Despesas Exceto Intra-Orçamentárias";
const expenses = (
  [
    ["DESPESAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)", 1000, 1100],
    ["Legislativa", 50, 55],
    ["Ação Legislativa", 50, 55],
    ["Saúde", 300, 350],
    ["Atenção Básica", 200, 230],
    ["FU10 - Administração Geral", 100, 120],
    ["Educação", 250, 260],
    ["Ensino Fundamental", 250, 260],
  ] as const
).flatMap(([conta, ini, atu]) =>
  [
    ["DOTAÇÃO INICIAL", ini],
    ["DOTAÇÃO ATUALIZADA (a)", atu],
  ].map(([coluna, valor]) => ({
    exercicio: 2026,
    periodo: 2,
    cod_ibge: 4309209,
    anexo: "RREO-Anexo 02",
    rotulo: ROT02,
    coluna,
    cod_conta: "RREO2TotalDespesas",
    conta,
    valor,
  })),
);
for (const [exercicio, anexo, rows] of [
  [2026, "RREO-Anexo 01", revenue(2026, 1)],
  [2025, "RREO-Anexo 01", revenue(2025, 0.5)],
  [2026, "RREO-Anexo 02", expenses],
] as const) {
  await prisma.sourceDocument.create({
    data: {
      sourceId: siconfi.id,
      municipalityId: m.id,
      externalId: `rreo:${exercicio}:2:${anexo}`,
      title: `RREO ${exercicio}, 2º bimestre — ${anexo} (fictício)`,
      url: "https://example.org/e2e/siconfi",
      contentHash: `e2e-${exercicio}-${anexo}`,
      rawData: { ente: "4309209", exercicio, periodo: 2, anexo, rows },
    },
  });
}

// RGF fictício no formato real (Anexo 01 pessoal, Anexo 02 dívida), dois exercícios para a evolução.
const rgfRow = (
  exercicio: number,
  periodo: number,
  anexo: string,
  cod: string,
  conta: string,
  coluna: string,
  valor: number | null,
) => ({
  exercicio,
  periodo,
  periodicidade: "Q",
  cod_ibge: 4309209,
  co_poder: "E",
  anexo,
  rotulo: "Padrão",
  coluna,
  cod_conta: cod,
  conta,
  valor,
});
const debt = (exercicio: number, periodo: number, k: number) => {
  const cols = [
    "SALDO DO EXERCÍCIO ANTERIOR",
    "Até o 1º Quadrimestre",
    "Até o 2º Quadrimestre",
    "Até o 3º Quadrimestre",
  ];
  const lines: [string, string, number][] = [
    ["DividaConsolidada", "DÍVIDA CONSOLIDADA - DC (I)", 800],
    ["RGF2Financiamentos", "Financiamentos", 300],
    ["DividaConsolidadaLiquida", "DÍVIDA CONSOLIDADA LÍQUIDA (DCL) (III) = (I - II)", 700],
    ["PercentualDaDCLSobreARCL", "% da DCL sobre a RCL AJUSTADA (III/VI)", 50],
    [
      "LimiteDefinidoPorResolucaoDoSenadoFederal",
      "LIMITE DEFINIDO POR RESOLUÇÃO DO SENADO FEDERAL",
      1680,
    ],
    ["LimiteDeAlerta", "LIMITE DE ALERTA (inciso III do § 1º do art. 59 da LRF)", 1512],
  ];
  return lines.flatMap(([cod, conta, v]) =>
    cols.map((c, i) =>
      rgfRow(
        exercicio,
        periodo,
        "RGF-Anexo 02",
        cod,
        conta,
        c,
        i === 0 ? v : i <= periodo ? v * k : null,
      ),
    ),
  );
};
const personnel = (exercicio: number, periodo: number) => [
  ...(
    [
      ["DespesaComPessoalBruta", "DESPESA BRUTA COM PESSOAL (I)", 600],
      ["DespesaComPessoalAtivoBruta", "Pessoal Ativo", 450],
      ["DespesaComPessoalInativoEPensionistasBruta", "Pessoal Inativo e Pensionistas", 150],
      ["DespesaComPessoalLiquida", "DESPESA LÍQUIDA COM PESSOAL (III) = (I - II)", 500],
    ] as const
  ).flatMap(([cod, conta, v]) => [
    rgfRow(exercicio, periodo, "RGF-Anexo 01", cod, conta, "<MR>", v / 12),
    rgfRow(exercicio, periodo, "RGF-Anexo 01", cod, conta, "TOTAL (ÚLTIMOS 12 MESES) (a)", v),
  ]),
  rgfRow(
    exercicio,
    periodo,
    "RGF-Anexo 01",
    "ReceitaCorrenteLiquidaLimiteLegal",
    "RECEITA CORRENTE LIQUIDA - RCL (IV)",
    "Valor",
    1400,
  ),
];
for (const [exercicio, periodo, anexo, rows] of [
  [2026, 2, "RGF-Anexo 02", debt(2026, 2, 1.1)],
  [2025, 3, "RGF-Anexo 02", debt(2025, 3, 1)],
  [2026, 2, "RGF-Anexo 01", personnel(2026, 2)],
] as const) {
  await prisma.sourceDocument.create({
    data: {
      sourceId: siconfi.id,
      municipalityId: m.id,
      externalId: `rgf:${exercicio}:${periodo}:${anexo}`,
      title: `RGF ${exercicio}, ${periodo}º quadrimestre — ${anexo} (fictício)`,
      url: "https://example.org/e2e/siconfi-rgf",
      contentHash: `e2e-rgf-${exercicio}-${anexo}`,
      rawData: { ente: "4309209", exercicio, periodo, periodicidade: "Q", anexo, rows },
    },
  });
}

// RGF fictício da Câmara (co_poder=L, só o Anexo 01), mesmo período da Prefeitura, para a página Folha.
await prisma.sourceDocument.create({
  data: {
    sourceId: siconfi.id,
    municipalityId: m.id,
    externalId: "rgf-camara:2026:2:RGF-Anexo 01",
    title: "RGF Câmara 2026, 2º quadrimestre — RGF-Anexo 01 (fictício)",
    url: "https://example.org/e2e/siconfi-rgf-camara",
    contentHash: "e2e-rgf-camara-2026",
    rawData: {
      ente: "4309209",
      exercicio: 2026,
      periodo: 2,
      periodicidade: "Q",
      anexo: "RGF-Anexo 01",
      poder: "L",
      rows: (
        [
          ["DespesaComPessoalBruta", "DESPESA BRUTA COM PESSOAL (I)", 24],
          ["DespesaComPessoalAtivoBruta", "Pessoal Ativo", 20],
          ["DespesaComPessoalInativoEPensionistasBruta", "Pessoal Inativo e Pensionistas", 4],
        ] as const
      ).map(([cod, conta, v]) => ({
        ...rgfRow(2026, 2, "RGF-Anexo 01", cod, conta, "TOTAL (ÚLTIMOS 12 MESES) (a)", v),
        co_poder: "L",
      })),
    },
  },
});

// Comparar cidades: fechamentos fictícios no formato real (Portão sem RGF, para testar o traço).
const cmpRow = (
  ibge: string,
  pop: number,
  anexo: string,
  rotulo: string,
  coluna: string,
  cod: string,
  conta: string,
  valor: number,
) => ({
  exercicio: 2025,
  periodo: 6,
  cod_ibge: Number(ibge),
  populacao: pop,
  anexo,
  rotulo,
  coluna,
  cod_conta: cod,
  conta,
  valor,
});
const cmpCity = (
  ibge: string,
  nome: string,
  pop: number,
  receita: number,
  saude: number,
  divida: number | null,
) => {
  const docs: [string, ReturnType<typeof cmpRow>[]][] = [
    [
      "RREO-Anexo 01",
      [
        cmpRow(
          ibge,
          pop,
          "RREO-Anexo 01",
          "Padrão",
          "PREVISÃO ATUALIZADA (a)",
          "ReceitasExcetoIntraOrcamentarias",
          "RECEITAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)",
          receita,
        ),
        cmpRow(
          ibge,
          pop,
          "RREO-Anexo 01",
          "Padrão",
          "Até o Bimestre (c)",
          "ReceitasExcetoIntraOrcamentarias",
          "RECEITAS (EXCETO INTRA-ORÇAMENTÁRIAS) (I)",
          receita,
        ),
        cmpRow(
          ibge,
          pop,
          "RREO-Anexo 01",
          "Padrão",
          "Até o Bimestre (c)",
          "Impostos",
          "Impostos",
          receita / 4,
        ),
      ],
    ],
    [
      "RREO-Anexo 02",
      [
        cmpRow(
          ibge,
          pop,
          "RREO-Anexo 02",
          "Total das Despesas Exceto Intra-Orçamentárias",
          "DOTAÇÃO ATUALIZADA (a)",
          "RREO2TotalDespesas",
          "Saúde",
          saude,
        ),
        cmpRow(
          ibge,
          pop,
          "RREO-Anexo 02",
          "Total das Despesas Exceto Intra-Orçamentárias",
          "DOTAÇÃO ATUALIZADA (a)",
          "RREO2TotalDespesas",
          "Educação",
          saude / 2,
        ),
      ],
    ],
  ];
  if (divida !== null) {
    docs.push([
      "RGF-Anexo 02",
      [
        cmpRow(
          ibge,
          pop,
          "RGF-Anexo 02",
          "Padrão",
          "Até o 3º Quadrimestre",
          "PercentualDaDCLSobreARCL",
          "% da DCL sobre a RCL AJUSTADA (III/VI)",
          divida,
        ),
      ],
    ]);
  }
  return docs.map(([anexo, rows]) => ({ ibge, nome, anexo, rows }));
};
for (const d of [
  ...cmpCity("4309209", "Gravataí", 1000, 5_000_000, 1_000_000, 60),
  ...cmpCity("4304606", "Canoas", 2000, 12_000_000, 2_400_000, 20),
  ...cmpCity("4314803", "Portão", 500, 2_000_000, 300_000, null),
]) {
  await prisma.sourceDocument.create({
    data: {
      sourceId: siconfi.id,
      municipalityId: m.id,
      externalId: `cmp:${d.ibge}:2025:${d.anexo}`,
      title: `${d.nome}: ${d.anexo} 2025 (fictício)`,
      url: `https://example.org/e2e/cmp/${d.ibge}/${encodeURIComponent(d.anexo)}`,
      contentHash: `e2e-cmp-${d.ibge}-${d.anexo}`,
      rawData: { ente: d.ibge, nome: d.nome, exercicio: 2025, anexo: d.anexo, rows: d.rows },
    },
  });
}

// DCA Anexo I-C fictícia no formato real (ISS, IPTU, ITBI); 2024 sem ITBI, para testar o traço.
const dcaRow = (exercicio: number, coluna: string, cod: string, conta: string, valor: number) => ({
  exercicio,
  instituicao: "Prefeitura Municipal de Gravataí - RS",
  cod_ibge: 4309209,
  uf: "RS",
  anexo: "DCA-Anexo I-C",
  rotulo: "Padrão",
  coluna,
  cod_conta: cod,
  conta,
  valor,
  populacao: 1000,
});
const ISS = [
  "RO1.1.1.4.51.1.0",
  "1.1.1.4.51.1.0 - Imposto sobre Serviços de Qualquer Natureza - ISSQN",
] as const;
const IPTU = [
  "RO1.1.1.2.50.0.0",
  "1.1.1.2.50.0.0 - Imposto sobre a Propriedade Predial e Territorial Urbana",
] as const;
const ITBI = [
  "RO1.1.1.2.53.0.0",
  '1.1.1.2.53.0.0 - Impostos sobre Transmissão "Inter Vivos" de Bens Imóveis',
] as const;
for (const [exercicio, rows] of [
  [
    2025,
    [
      dcaRow(2025, "Receitas Brutas Realizadas", ...ISS, 910000.5),
      dcaRow(2025, "Outras Deduções da Receita", ...ISS, 1200),
      dcaRow(2025, "Receitas Brutas Realizadas", ...IPTU, 520000),
      dcaRow(2025, "Receitas Brutas Realizadas", ...ITBI, 330000),
    ],
  ],
  [
    2024,
    [
      dcaRow(2024, "Receitas Brutas Realizadas", ...ISS, 850000),
      dcaRow(2024, "Receitas Brutas Realizadas", ...IPTU, 480000),
    ],
  ],
] as const) {
  await prisma.sourceDocument.create({
    data: {
      sourceId: siconfi.id,
      municipalityId: m.id,
      externalId: `dca:${exercicio}:DCA-Anexo I-C`,
      title: `DCA ${exercicio} — DCA-Anexo I-C (fictício)`,
      url: `https://example.org/e2e/dca/${exercicio}`,
      contentHash: `e2e-dca-${exercicio}`,
      rawData: { ente: "4309209", exercicio, anexo: "DCA-Anexo I-C", rows: [...rows] },
    },
  });
}

// Regra de IPTU fictícia publicada, para o simulador.
const iptu = parseIptuRule(
  JSON.parse(readFileSync(new URL("./iptu-ficticio.json", import.meta.url), "utf8")),
);
if (!iptu.ok) throw new Error(JSON.stringify(iptu.issues));
await prisma.taxRule.deleteMany({ where: { municipalityId: m.id } });
await prisma.taxRule.create({
  data: {
    municipalityId: m.id,
    tax: "IPTU",
    fiscalYear: iptu.data.fiscalYear,
    version: 1,
    name: iptu.data.name,
    parameters: iptu.data,
    legalBasis: iptu.data.legalBasis,
    legalBasisUrl: iptu.data.legalBasisUrl,
    effectiveFrom: new Date(`${iptu.data.effectiveFrom}T00:00:00Z`),
    status: "PUBLISHED",
  },
});

console.warn("Fixture de licitações e contratos E2E aplicada.");
await prisma.$disconnect();
