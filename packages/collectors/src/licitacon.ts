import { unzipSync } from "fflate";
import { maskCpf } from "./pncp";
import type { CollectedRecord, Collector, CollectorContext } from "./types";

/**
 * LicitaCon (TCE-RS): licitações que os órgãos do RS enviam ao Tribunal de Contas, publicadas como
 * dados abertos em https://dados.tce.rs.gov.br (CKAN).
 *
 * O que foi conferido nas páginas oficiais (02/12/2026):
 *  - conjunto por órgão "Licitações <ÓRGÃO>", arquivo ZIP em
 *    https://dados.tce.rs.gov.br/dados/licitacon/licitacao/orgao/<CD_ORGAO>.csv.zip
 *    (ex.: Canoas, 44500), com 14 arquivos CSV do leiaute LicitaCon acrescidos do campo CD_ORGAO;
 *  - atualização semanal por órgão (consolidado do ano: diária);
 *  - colunas da tabela LICITACAO: "LicitaCon Manual do leiaute do e-Validador" 1.4
 *    (https://tcers.tc.br/repo/cex/licitacon/cpt/eValidador_LicitaCon_Manual_Leiaute_1.4.pdf).
 *
 * O separador, a codificação e o nome exato do arquivo dentro do ZIP não estão descritos nas páginas,
 * por isso o leitor detecta o cabeçalho pela coluna NR_LICITACAO e o separador pela linha do cabeçalho.
 * Os órgãos de Gravataí são achados pela busca padrão do CKAN (package_search) ou informados em
 * config.orgaos. Nenhum endpoint fora desses é usado.
 */
export const LICITACON_BASE = "https://dados.tce.rs.gov.br";
export const LICITACON_LAYOUT_URL =
  "https://tcers.tc.br/repo/cex/licitacon/cpt/eValidador_LicitaCon_Manual_Leiaute_1.4.pdf";

export interface LicitaconOrgao {
  /** Código do órgão no TCE-RS (CD_ORGAO), ex.: "44500". */
  code: string;
  /** Nome como aparece no conjunto, ex.: "PM DE GRAVATAI". */
  name: string;
  /** Página do conjunto de dados (link de origem mostrado no site). */
  datasetUrl: string;
  zipUrl: string;
}

export interface LicitaconLicitacao {
  orgao: { code: string; name: string };
  /** Linha da tabela LICITACAO, com CPF mascarado. */
  row: Record<string, string>;
  /** Itens da licitação (item.csv). Sem documento do vencedor. Ausente em coletas antigas. */
  itens?: LicitaconItem[];
}

/**
 * Item da tabela ITEM (item.csv). Colunas conferidas no arquivo real do órgão 49100 (PM de Gravataí)
 * em 03/12/2026: NR_LOTE, NR_ITEM, DS_ITEM, QT_ITENS, SG_UNIDADE_MEDIDA, VL_UNITARIO_ESTIMADO,
 * VL_UNITARIO_HOMOLOGADO, TP_RESULTADO_ITEM, PC_BDI_ESTIMADO, PC_BDI_HOMOLOGADO (valores com ponto decimal).
 */
export interface LicitaconItem {
  lote: string;
  item: string;
  descricao: string;
  quantidade: string;
  unidade: string;
  estimado: string;
  homologado: string;
  resultado: string;
  bdiEstimado: string;
  bdiHomologado: string;
}

export const licitacaoKey = (r: Record<string, string>) =>
  `${r.NR_LICITACAO}|${r.ANO_LICITACAO}|${r.CD_TIPO_MODALIDADE}`;

export function toItem(r: Record<string, string>): LicitaconItem {
  return {
    lote: r.NR_LOTE ?? "",
    item: r.NR_ITEM ?? "",
    descricao: (r.DS_ITEM ?? "").trim(),
    quantidade: r.QT_ITENS ?? "",
    unidade: (r.SG_UNIDADE_MEDIDA ?? "").trim(),
    estimado: r.VL_UNITARIO_ESTIMADO ?? "",
    homologado: r.VL_UNITARIO_HOMOLOGADO ?? "",
    resultado: r.TP_RESULTADO_ITEM ?? "",
    bdiEstimado: r.PC_BDI_ESTIMADO ?? "",
    bdiHomologado: r.PC_BDI_HOMOLOGADO ?? "",
  };
}

/** Itens do ZIP do órgão, agrupados pela licitação (número|ano|modalidade). */
export function readItemsByLicitacao(files: Record<string, Uint8Array>) {
  const out = new Map<string, LicitaconItem[]>();
  const table = findTable(files, ["ITEM", "ITENS"]);
  if (!table) return out;
  for (const r of parseTable(decodeText(table.bytes), "DS_ITEM")) {
    if (!r.NR_LICITACAO || !r.NR_ITEM) continue;
    const k = licitacaoKey(r);
    const list = out.get(k) ?? [];
    list.push(toItem(r));
    out.set(k, list);
  }
  return out;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

export type LicitaconKind = "licitacao" | "contrato";

export const zipUrlFor = (code: string, kind: LicitaconKind = "licitacao") =>
  `${LICITACON_BASE}/dados/licitacon/${kind}/orgao/${code}.csv.zip`;

const TITLE_PREFIX: Record<LicitaconKind, string> = {
  licitacao: "LICITACOES ",
  contrato: "CONTRATOS ",
};

interface CkanPackage {
  name: string;
  title: string;
  resources?: { url?: string; format?: string }[];
}

/**
 * Órgãos do município no catálogo: conjuntos "Licitações ..." cujo título contém o nome da cidade
 * e cujo recurso segue o padrão /licitacao/orgao/<código>.csv.zip.
 */
export async function discoverOrgaos(
  fetch: CollectorContext["fetch"],
  city = "GRAVATAI",
  kind: LicitaconKind = "licitacao",
): Promise<LicitaconOrgao[]> {
  const prefix = TITLE_PREFIX[kind];
  const url = `${LICITACON_BASE}/api/3/action/package_search?q=${encodeURIComponent(
    `${prefix.trim().toLowerCase()} ${city.toLowerCase()}`,
  )}&rows=100`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`LicitaCon: catálogo respondeu HTTP ${res.status}`);
  const body = (await res.json()) as { success?: boolean; result?: { results?: CkanPackage[] } };
  const out: LicitaconOrgao[] = [];
  for (const p of body.result?.results ?? []) {
    const title = norm(p.title ?? "");
    if (!title.startsWith(prefix) || !new RegExp(`\\b${city}\\b`).test(title)) continue;
    const re = new RegExp(`/dados/licitacon/${kind}/orgao/(\\d+)\\.csv\\.zip$`);
    for (const r of p.resources ?? []) {
      const m = re.exec(r.url ?? "");
      if (!m) continue;
      out.push({
        code: m[1]!,
        name: (p.title ?? "").replace(/^(Licitações|Contratos)\s+/i, "").trim(),
        datasetUrl: `${LICITACON_BASE}/dataset/${p.name}`,
        zipUrl: r.url!,
      });
    }
  }
  return out;
}

/** Decodifica em UTF-8; se aparecerem caracteres inválidos, usa Windows-1252 ("ANSI" do leiaute). */
export function decodeText(bytes: Uint8Array): string {
  let text = new TextDecoder("utf-8").decode(bytes);
  if (text.includes("\uFFFD")) text = new TextDecoder("windows-1252").decode(bytes);
  return text.replace(/^\uFEFF/, "");
}

/** Divide uma linha respeitando aspas (padrão CSV), com o separador informado. */
export function splitLine(line: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur === "") quoted = true;
    else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out.map((v) => v.trim());
}

/** Lê uma tabela do leiaute: acha a linha de cabeçalho pela coluna-chave e detecta o separador. */
export function parseTable(text: string, keyColumn: string): Record<string, string>[] {
  const lines = text.split(/\r?\n/);
  const headerIdx = lines.findIndex((l) => l.toUpperCase().includes(keyColumn));
  if (headerIdx < 0) return [];
  const header = lines[headerIdx]!;
  const sep = ["|", ";", ",", "\t"].sort(
    (a, b) => header.split(b).length - header.split(a).length,
  )[0]!;
  const cols = splitLine(header, sep).map((c) => c.replace(/^"|"$/g, "").toUpperCase());
  const rows: Record<string, string>[] = [];
  for (const line of lines.slice(headerIdx + 1)) {
    if (!line.trim()) continue;
    const values = splitLine(line, sep);
    const row: Record<string, string> = {};
    cols.forEach((c, i) => {
      if (c) row[c] = values[i] ?? "";
    });
    rows.push(row);
  }
  return rows;
}

/** Arquivo da tabela LICITACAO dentro do ZIP (LICITACAO ou LICITACOES, .csv ou .txt). */
export function findTable(files: Record<string, Uint8Array>, names: string[]) {
  const wanted = new Set(names.map((n) => n.toUpperCase()));
  const key = Object.keys(files).find((f) => {
    const base = f.split("/").pop()!.toUpperCase();
    return wanted.has(base.replace(/\.(CSV|TXT)$/, ""));
  });
  return key ? { name: key, bytes: files[key]! } : null;
}

/** CPF (TP_DOCUMENTO = F) nunca é guardado completo. */
export function sanitizeLicitacao(row: Record<string, string>): Record<string, string> {
  const out = { ...row };
  for (const who of ["FORNECEDOR", "VENCEDOR"]) {
    const tp = out[`TP_DOCUMENTO_${who}`];
    const nr = out[`NR_DOCUMENTO_${who}`];
    if (nr && (tp === "F" || nr.replace(/\D/g, "").length === 11)) {
      out[`NR_DOCUMENTO_${who}`] = maskCpf(nr) ?? "";
    }
  }
  return out;
}

export async function readLicitacoes(
  fetch: CollectorContext["fetch"],
  orgao: LicitaconOrgao,
  minYear: number,
): Promise<{ records: CollectedRecord<LicitaconLicitacao>[]; files: string[] }> {
  const res = await fetch(orgao.zipUrl, { headers: { Accept: "application/zip" } });
  if (!res.ok) throw new Error(`LicitaCon: ${orgao.zipUrl} respondeu HTTP ${res.status}`);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const table = findTable(files, ["LICITACAO", "LICITACOES"]);
  if (!table) {
    throw new Error(
      `LicitaCon: tabela LICITACAO não encontrada no ZIP de ${orgao.name} (arquivos: ${Object.keys(files).join(", ")})`,
    );
  }
  const text = decodeText(table.bytes);
  if (!/NR_LICITACAO/i.test(text.slice(0, 20_000))) {
    // Mostra só a primeira linha (cabeçalho ou controle), nunca dados de pessoas.
    throw new Error(
      `LicitaCon: coluna NR_LICITACAO não encontrada em ${table.name}; primeira linha: ${text.split(/\r?\n/)[0]!.slice(0, 300)}`,
    );
  }
  const rows = parseTable(text, "NR_LICITACAO");
  const items = readItemsByLicitacao(files);
  const records: CollectedRecord<LicitaconLicitacao>[] = [];
  for (const raw of rows) {
    const ano = Number(raw.ANO_LICITACAO);
    if (!raw.NR_LICITACAO || !Number.isFinite(ano) || ano < minYear) continue;
    const row = sanitizeLicitacao(raw);
    const mod = row.CD_TIPO_MODALIDADE ?? "";
    records.push({
      externalId: `licitacon:${row.CD_ORGAO || orgao.code}:${ano}:${mod}:${row.NR_LICITACAO}`,
      url: orgao.datasetUrl,
      title: `${mod} ${row.NR_LICITACAO}/${ano} · ${orgao.name}`,
      data: {
        orgao: { code: orgao.code, name: orgao.name },
        row,
        itens: items.get(licitacaoKey(row)) ?? [],
      },
    });
  }
  return { records, files: Object.keys(files) };
}

/** Órgãos fixados em config.orgaos ou achados no catálogo (cidade em config.cidade). */
export async function resolveOrgaos(ctx: CollectorContext, kind: LicitaconKind) {
  const cfg = ctx.config ?? {};
  const city = typeof cfg.cidade === "string" ? norm(cfg.cidade) : "GRAVATAI";
  const fixed = Array.isArray(cfg.orgaos)
    ? (cfg.orgaos as unknown[])
        .map((o) =>
          typeof o === "string"
            ? { code: o, name: `Órgão ${o}` }
            : (o as { code?: string; name?: string }),
        )
        .filter((o): o is { code: string; name: string } => Boolean(o?.code))
        .map((o) => ({
          code: o.code,
          name: o.name ?? `Órgão ${o.code}`,
          datasetUrl: `${LICITACON_BASE}/dataset/`,
          zipUrl: zipUrlFor(o.code, kind),
        }))
    : null;
  const orgaos = fixed ?? (await discoverOrgaos(ctx.fetch, city, kind));
  if (orgaos.length === 0) {
    throw new Error(
      `LicitaCon: nenhum órgão de ${city} encontrado no catálogo; informe config.orgaos.`,
    );
  }
  return orgaos;
}

export const licitaconLicitacoesCollector: Collector<LicitaconLicitacao> = {
  key: "tcers.licitacon.licitacoes",
  sourceSlug: "tce-rs",
  agent: "licitacoes",
  description:
    "Licitações dos órgãos de Gravataí enviadas ao TCE-RS (LicitaCon, dados abertos por órgão).",
  minRequestIntervalMs: 3000,
  async run(ctx) {
    const cfg = ctx.config ?? {};
    const now = ctx.now?.() ?? new Date();
    const minYear = Number(cfg.desdeAno) || now.getFullYear() - 4;
    const orgaos = await resolveOrgaos(ctx, "licitacao");
    const records: CollectedRecord<LicitaconLicitacao>[] = [];
    for (const o of orgaos) records.push(...(await readLicitacoes(ctx.fetch, o, minYear)).records);
    return { records, nextCursor: null };
  },
};

// ---------------------------------------------------------------------------------------------
// Contratos. Colunas conferidas no arquivo real (VPS, 02/12/2026): contrato.csv, pessoas.csv,
// alteracao.csv (e outras 6 tabelas não usadas). CSV com vírgula, cabeçalho na 1ª linha, BOM UTF-8.
// ---------------------------------------------------------------------------------------------

export interface LicitaconContratoAlteracao {
  sq: string;
  operacao: string;
  outraOperacao: string;
  diasNovoPrazo: string;
  acrescimo: string;
  reducao: string;
}

export interface LicitaconContrato {
  orgao: { code: string; name: string };
  /** Linha de contrato.csv, com CPF mascarado. */
  row: Record<string, string>;
  /** Só nome e tipo do contratado (pessoas.csv); endereço, telefone e e-mail não são guardados. */
  contratado: { nome: string | null; tipoPessoa: string | null };
  alteracoes: LicitaconContratoAlteracao[];
}

const contractKey = (r: Record<string, string>) =>
  [
    r.NR_LICITACAO,
    r.ANO_LICITACAO,
    r.CD_TIPO_MODALIDADE,
    r.TP_INSTRUMENTO,
    r.NR_CONTRATO,
    r.ANO_CONTRATO,
  ].join("|");

function maskDoc(tp: string | undefined, nr: string | undefined) {
  if (!nr) return nr ?? "";
  return tp === "F" || nr.replace(/\D/g, "").length === 11 ? (maskCpf(nr) ?? "") : nr;
}

export async function readContratos(
  fetch: CollectorContext["fetch"],
  orgao: LicitaconOrgao,
  minYear: number,
): Promise<CollectedRecord<LicitaconContrato>[]> {
  const res = await fetch(orgao.zipUrl, { headers: { Accept: "application/zip" } });
  if (!res.ok) throw new Error(`LicitaCon: ${orgao.zipUrl} respondeu HTTP ${res.status}`);
  const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
  const table = findTable(files, ["CONTRATO", "CONTRATOS"]);
  if (!table) {
    throw new Error(
      `LicitaCon: tabela CONTRATO não encontrada no ZIP de ${orgao.name} (arquivos: ${Object.keys(files).join(", ")})`,
    );
  }
  const text = decodeText(table.bytes);
  if (!/NR_CONTRATO/i.test(text.slice(0, 20_000))) {
    throw new Error(
      `LicitaCon: coluna NR_CONTRATO não encontrada em ${table.name}; primeira linha: ${text.split(/\r?\n/)[0]!.slice(0, 300)}`,
    );
  }
  const rows = parseTable(text, "NR_CONTRATO");

  const people = new Map<string, { nome: string | null; tipoPessoa: string | null }>();
  const pessoas = findTable(files, ["PESSOAS"]);
  if (pessoas) {
    for (const p of parseTable(decodeText(pessoas.bytes), "NR_DOCUMENTO")) {
      people.set(`${p.TP_DOCUMENTO}|${p.NR_DOCUMENTO}`, {
        nome: p.NM_PESSOA?.trim() || null,
        tipoPessoa: p.TP_PESSOA || null,
      });
    }
  }
  const changes = new Map<string, LicitaconContratoAlteracao[]>();
  const alteracao = findTable(files, ["ALTERACAO", "ALTERACAO_CONTRATO"]);
  if (alteracao) {
    for (const a of parseTable(decodeText(alteracao.bytes), "NR_CONTRATO")) {
      const k = contractKey(a);
      const list = changes.get(k) ?? [];
      list.push({
        sq: a.SQ_EVENTO ?? String(list.length + 1),
        operacao: a.CD_TIPO_OPERACAO ?? "",
        outraOperacao: a.DS_OUTRA_OPERACAO ?? "",
        diasNovoPrazo: a.NR_DIAS_NOVO_PRAZO ?? "",
        acrescimo: a.VL_ACRESCIMO ?? "",
        reducao: a.VL_REDUCAO ?? "",
      });
      changes.set(k, list);
    }
  }

  const out: CollectedRecord<LicitaconContrato>[] = [];
  for (const raw of rows) {
    const ano = Number(raw.ANO_CONTRATO);
    if (!raw.NR_CONTRATO || !Number.isFinite(ano) || ano < minYear) continue;
    const person = people.get(`${raw.TP_DOCUMENTO}|${raw.NR_DOCUMENTO}`) ?? {
      nome: null,
      tipoPessoa: null,
    };
    const row: Record<string, string> = {
      ...raw,
      NR_DOCUMENTO: maskDoc(raw.TP_DOCUMENTO, raw.NR_DOCUMENTO),
    };
    const link = row.LINK_LICITACON_CIDADAO?.trim();
    out.push({
      externalId: `licitacon:${row.CD_ORGAO || orgao.code}:${row.ANO_LICITACAO}:${row.CD_TIPO_MODALIDADE}:${row.NR_LICITACAO}:${row.TP_INSTRUMENTO}:${row.NR_CONTRATO}/${row.ANO_CONTRATO}`,
      url: link && /^https:\/\//i.test(link) ? link : orgao.datasetUrl,
      title: `Contrato ${row.NR_CONTRATO}/${row.ANO_CONTRATO} · ${orgao.name}`,
      data: {
        orgao: { code: orgao.code, name: row.NM_ORGAO?.trim() || orgao.name },
        row,
        contratado: person,
        alteracoes: changes.get(contractKey(raw)) ?? [],
      },
    });
  }
  return out;
}

export const licitaconContratosCollector: Collector<LicitaconContrato> = {
  key: "tcers.licitacon.contratos",
  sourceSlug: "tce-rs",
  agent: "licitacoes",
  description:
    "Contratos e aditivos dos órgãos de Gravataí enviados ao TCE-RS (LicitaCon, dados abertos por órgão).",
  minRequestIntervalMs: 3000,
  async run(ctx) {
    const cfg = ctx.config ?? {};
    const now = ctx.now?.() ?? new Date();
    const minYear = Number(cfg.desdeAno) || now.getFullYear() - 4;
    const orgaos = await resolveOrgaos(ctx, "contrato");
    const records: CollectedRecord<LicitaconContrato>[] = [];
    for (const o of orgaos) records.push(...(await readContratos(ctx.fetch, o, minYear)));
    return { records, nextCursor: null };
  },
};
