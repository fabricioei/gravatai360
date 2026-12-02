/**
 * Licitações e contratos FICTÍCIOS para os testes E2E, no formato do manual do PNCP.
 * Só roda contra um banco cujo nome termina em "_test" — nunca em desenvolvimento ou produção.
 * Passa pelo mesmo caminho de projeção usado pelo coletor.
 */
import { readFileSync } from "node:fs";
import { parseIptuRule } from "@g360/shared";
import { createPrismaClient } from "../src/client";
import { projectPncpDocument } from "../src/pncp-projection";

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
// RREO fictício (formato das linhas do SICONFI) para a página de execução orçamentária.
const siconfi = await prisma.publicSource.findUniqueOrThrow({ where: { slug: "siconfi" } });
await prisma.sourceDocument.deleteMany({ where: { sourceId: siconfi.id } });
const rreoRows = [
  ["RECEITAS (EXCETO INTRA) FICTÍCIAS", "PREVISÃO INICIAL", 1000.5],
  ["RECEITAS (EXCETO INTRA) FICTÍCIAS", "RECEITAS REALIZADAS", 400.25],
  ["DESPESAS FICTÍCIAS", "PREVISÃO INICIAL", 900],
].map(([conta, coluna, valor]) => ({
  exercicio: 2026,
  periodo: 2,
  cod_ibge: 4309209,
  anexo: "RREO-Anexo 01",
  rotulo: "Padrão",
  coluna,
  conta,
  valor,
}));
await prisma.sourceDocument.create({
  data: {
    sourceId: siconfi.id,
    municipalityId: m.id,
    externalId: "rreo:2026:2:RREO-Anexo 01",
    title: "RREO 2026, 2º bimestre (fictício)",
    url: "https://example.org/e2e/siconfi",
    contentHash: "e2e",
    rawData: {
      ente: "4309209",
      exercicio: 2026,
      periodo: 2,
      anexo: "RREO-Anexo 01",
      rows: rreoRows,
    },
  },
});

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
