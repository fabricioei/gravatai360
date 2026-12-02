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
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase();

export const zipUrlFor = (code: string) =>
  `${LICITACON_BASE}/dados/licitacon/licitacao/orgao/${code}.csv.zip`;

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
): Promise<LicitaconOrgao[]> {
  const url = `${LICITACON_BASE}/api/3/action/package_search?q=${encodeURIComponent(
    `licitacoes ${city.toLowerCase()}`,
  )}&rows=100`;
  const res = await fetch(url, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`LicitaCon: catálogo respondeu HTTP ${res.status}`);
  const body = (await res.json()) as { success?: boolean; result?: { results?: CkanPackage[] } };
  const out: LicitaconOrgao[] = [];
  for (const p of body.result?.results ?? []) {
    const title = norm(p.title ?? "");
    if (!title.startsWith("LICITACOES ") || !new RegExp(`\\b${city}\\b`).test(title)) continue;
    for (const r of p.resources ?? []) {
      const m = /\/dados\/licitacon\/licitacao\/orgao\/(\d+)\.csv\.zip$/.exec(r.url ?? "");
      if (!m) continue;
      out.push({
        code: m[1]!,
        name: (p.title ?? "").replace(/^Licitações\s+/i, "").trim(),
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
      data: { orgao: { code: orgao.code, name: orgao.name }, row },
    });
  }
  return { records, files: Object.keys(files) };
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
            zipUrl: zipUrlFor(o.code),
          }))
      : null;
    const orgaos = fixed ?? (await discoverOrgaos(ctx.fetch, city));
    if (orgaos.length === 0) {
      throw new Error(
        `LicitaCon: nenhum órgão de ${city} encontrado no catálogo; informe config.orgaos.`,
      );
    }
    const records: CollectedRecord<LicitaconLicitacao>[] = [];
    for (const o of orgaos) records.push(...(await readLicitacoes(ctx.fetch, o, minYear)).records);
    return { records, nextCursor: null };
  },
};
