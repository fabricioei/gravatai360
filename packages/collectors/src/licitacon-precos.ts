import { createHash } from "node:crypto";
import { unzipSync } from "fflate";
import {
  PRICE_METHOD_VERSION,
  PRICE_SOURCE,
  hasBdi,
  isAwardedResult,
  priceKey,
  type PriceSample,
} from "@g360/shared";
import {
  LICITACON_BASE,
  licitacaoKey,
  readItemsByLicitacao,
  resolveOrgaos,
  splitLine,
} from "./licitacon";
import type { CollectedRecord, Collector, CollectorContext } from "./types";

/**
 * Referência de preço dos itens das licitações de Gravataí, a partir das compras do mesmo item por outros
 * órgãos do RS no LicitaCon (TCE-RS).
 *
 * Conferido nas páginas oficiais em 03/12/2026 (navegador, dados.tce.rs.gov.br):
 *  - conjuntos "Licitações Consolidado <ano>" com o ZIP /dados/licitacon/licitacao/ano/<ano>.csv.zip
 *    (cerca de 300 MB), com as mesmas 14 tabelas do arquivo por órgão (item.csv, licitacao.csv...);
 *  - o servidor aceita requisição parcial (Range), então só item.csv (~90 MB compactado) e licitacao.csv
 *    (~25 MB) são baixados; o restante do ZIP (documentos, pessoas) não é lido;
 *  - CSV com vírgula, cabeçalho na 1ª linha, UTF-8; valores com ponto decimal.
 *
 * Metodologia e limites: ver @g360/shared price-reference (PRICE_RULES) e /licitacoes/precos.
 */

export interface PriceReferenceData {
  priceKey: string;
  /** Ano de referência (ano da licitação de Gravataí). Amostras: este ano e o anterior. */
  year: number;
  description: string;
  unit: string;
  samples: PriceSample[];
  sourceYears: number[];
  method: string;
}

interface ZipEntry {
  name: string;
  method: number;
  compressedSize: number;
  offset: number;
}

async function rangeBytes(fetch: CollectorContext["fetch"], url: string, range: string) {
  const res = await fetch(url, { headers: { Range: `bytes=${range}`, Accept: "application/zip" } });
  if (res.status !== 206) {
    throw new Error(
      `LicitaCon: ${url} não aceitou leitura parcial (HTTP ${res.status}); o consolidado não foi lido.`,
    );
  }
  return res;
}

/** Diretório central do ZIP (lido do fim do arquivo). ZIP64 não é tratado: os arquivos têm < 4 GB. */
export async function zipDirectory(fetch: CollectorContext["fetch"], url: string) {
  const res = await rangeBytes(fetch, url, "-65536");
  const total = Number(/\/(\d+)\s*$/.exec(res.headers.get("content-range") ?? "")?.[1]);
  const tail = new Uint8Array(await res.arrayBuffer());
  if (!Number.isFinite(total)) throw new Error(`LicitaCon: ${url} sem Content-Range.`);
  const dv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = tail.length - 22;
  while (eocd >= 0 && dv.getUint32(eocd, true) !== 0x06054b50) eocd--;
  if (eocd < 0) throw new Error(`LicitaCon: fim do ZIP não encontrado em ${url}.`);
  const count = dv.getUint16(eocd + 10, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  let p = cdOffset - (total - tail.length);
  if (p < 0) throw new Error(`LicitaCon: diretório do ZIP maior que o esperado em ${url}.`);
  const entries: ZipEntry[] = [];
  for (let i = 0; i < count; i++) {
    if (dv.getUint32(p, true) !== 0x02014b50) throw new Error(`LicitaCon: ZIP inválido em ${url}.`);
    const nameLen = dv.getUint16(p + 28, true);
    const extraLen = dv.getUint16(p + 30, true);
    const commentLen = dv.getUint16(p + 32, true);
    entries.push({
      method: dv.getUint16(p + 10, true),
      compressedSize: dv.getUint32(p + 20, true),
      offset: dv.getUint32(p + 42, true),
      name: new TextDecoder().decode(tail.subarray(p + 46, p + 46 + nameLen)),
    });
    p += 46 + nameLen + extraLen + commentLen;
  }
  return entries;
}

/** Lê uma tabela do ZIP remoto linha a linha, sem baixar o arquivo inteiro. */
export async function* zipTableLines(
  fetch: CollectorContext["fetch"],
  url: string,
  entry: ZipEntry,
): AsyncGenerator<string> {
  if (entry.compressedSize === 0xffffffff)
    throw new Error(`LicitaCon: ZIP64 não suportado (${url}).`);
  const head = new Uint8Array(
    await (await rangeBytes(fetch, url, `${entry.offset}-${entry.offset + 29}`)).arrayBuffer(),
  );
  const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (hv.getUint32(0, true) !== 0x04034b50)
    throw new Error(`LicitaCon: cabeçalho inválido em ${url}.`);
  const start = entry.offset + 30 + hv.getUint16(26, true) + hv.getUint16(28, true);
  const res = await rangeBytes(fetch, url, `${start}-${start + entry.compressedSize - 1}`);
  if (!res.body) throw new Error(`LicitaCon: resposta vazia de ${url}.`);
  let stream: ReadableStream<Uint8Array> = res.body;
  if (entry.method === 8) {
    stream = stream.pipeThrough(
      new DecompressionStream("deflate-raw") as unknown as ReadableWritablePair<
        Uint8Array,
        Uint8Array
      >,
    );
  } else if (entry.method !== 0) {
    throw new Error(`LicitaCon: compressão ${entry.method} não suportada (${entry.name}).`);
  }
  const reader = stream
    .pipeThrough(
      new TextDecoderStream("utf-8") as unknown as ReadableWritablePair<string, Uint8Array>,
    )
    .getReader();
  let rest = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (done) break;
    const parts = (rest + value).split("\n");
    rest = parts.pop() ?? "";
    for (const line of parts) yield line.replace(/\r$/, "");
  }
  if (rest.trim()) yield rest.replace(/\r$/, "");
}

/** Linhas de uma tabela CSV como objetos, com o separador detectado no cabeçalho. */
export async function* csvRows(
  lines: AsyncIterable<string>,
): AsyncGenerator<Record<string, string>> {
  let header: string[] | null = null;
  let sep = ",";
  for await (const raw of lines as AsyncIterable<string>) {
    const line: string = header ? raw : raw.replace(/^\uFEFF/, "");
    if (!line.trim()) continue;
    if (!header) {
      sep = ["|", ";", ",", "\t"].sort((a, b) => line.split(b).length - line.split(a).length)[0]!;
      header = splitLine(line, sep).map((c) => c.replace(/^"|"$/g, "").toUpperCase());
      continue;
    }
    const values = splitLine(line, sep);
    const row: Record<string, string> = {};
    header.forEach((c, i) => {
      // Colunas repetidas (TP_DOCUMENTO/NR_DOCUMENTO): fica a primeira.
      if (c && !(c in row)) row[c] = values[i] ?? "";
    });
    yield row;
  }
}

export const consolidatedUrl = (year: number) =>
  `${LICITACON_BASE}/dados/licitacon/licitacao/ano/${year}.csv.zip`;

const num = (v: string | undefined) => {
  const n = Number((v ?? "").trim().replace(",", "."));
  return Number.isFinite(n) ? n : null;
};

/** Item com preço homologado comparável: adjudicado, preço > 0, sem BDI e com chave. */
export function comparableKey(i: {
  descricao: string;
  unidade: string;
  homologado: string;
  resultado: string;
  bdiEstimado: string;
  bdiHomologado: string;
}) {
  if (!isAwardedResult(i.resultado)) return null;
  if (!((num(i.homologado) ?? 0) > 0)) return null;
  if (hasBdi(i.bdiEstimado, i.bdiHomologado)) return null;
  return priceKey(i.descricao, i.unidade);
}

const MAX_SAMPLES = 2000;

export const licitaconPrecosCollector: Collector<PriceReferenceData> = {
  key: "tcers.licitacon.precos",
  sourceSlug: "tce-rs",
  agent: "licitacoes",
  description:
    "Referência de preço dos itens das licitações de Gravataí: mediana do mesmo item comprado por outros órgãos do RS (LicitaCon consolidado, TCE-RS).",
  minRequestIntervalMs: 3000,
  requestTimeoutMs: 120_000,
  async run(ctx) {
    const cfg = ctx.config ?? {};
    const now = ctx.now?.() ?? new Date();
    const thisYear = now.getFullYear();
    const years: number[] = Array.isArray(cfg.anos)
      ? (cfg.anos as unknown[]).map(Number).filter((y) => Number.isInteger(y) && y > 2000)
      : [thisYear - 2, thisYear - 1, thisYear];
    if (years.length === 0) throw new Error("LicitaCon preços: nenhum ano de referência.");

    // 1. Itens comparáveis de Gravataí, por ano da licitação.
    const orgaos = await resolveOrgaos(ctx, "licitacao");
    const own = new Set(orgaos.map((o) => o.code));
    const wanted = new Map<number, Map<string, { description: string; unit: string }>>();
    for (const o of orgaos) {
      const res = await ctx.fetch(o.zipUrl, { headers: { Accept: "application/zip" } });
      if (!res.ok) throw new Error(`LicitaCon: ${o.zipUrl} respondeu HTTP ${res.status}`);
      const files = unzipSync(new Uint8Array(await res.arrayBuffer()));
      for (const [k, items] of readItemsByLicitacao(files)) {
        const year = Number(k.split("|")[1]);
        if (!years.includes(year)) continue;
        for (const i of items) {
          const key = comparableKey(i);
          if (!key) continue;
          const m = wanted.get(year) ?? new Map();
          if (!m.has(key)) m.set(key, { description: i.descricao, unit: i.unidade });
          wanted.set(year, m);
        }
      }
    }
    const allKeys = new Set([...wanted.values()].flatMap((m) => [...m.keys()]));

    // 2. Amostras de outros órgãos nos consolidados (ano de referência e anterior).
    const fileYears = [...new Set(years.flatMap((y) => [y - 1, y]))]
      .filter((y) => y <= thisYear)
      .sort();
    const samples = new Map<string, PriceSample[]>();
    const links = new Map<string, { url: string | null; name: string | null }>();
    const warnings: string[] = [];
    const readYears: number[] = [];
    for (const fy of fileYears) {
      const url = consolidatedUrl(fy);
      let entries: ZipEntry[];
      try {
        entries = await zipDirectory(ctx.fetch, url);
      } catch (e) {
        warnings.push(`Consolidado ${fy} não lido: ${e instanceof Error ? e.message : String(e)}`);
        continue;
      }
      const item = entries.find((e) => e.name.toLowerCase() === "item.csv");
      const lic = entries.find((e) => e.name.toLowerCase() === "licitacao.csv");
      if (!item) {
        warnings.push(
          `Consolidado ${fy} sem item.csv (arquivos: ${entries.map((e) => e.name).join(", ")}).`,
        );
        continue;
      }
      const needed = new Set<string>();
      for await (const r of csvRows(zipTableLines(ctx.fetch, url, item))) {
        if (!r.CD_ORGAO || own.has(r.CD_ORGAO)) continue;
        const year = Number(r.ANO_LICITACAO);
        if (!Number.isInteger(year)) continue;
        const i = {
          descricao: r.DS_ITEM ?? "",
          unidade: r.SG_UNIDADE_MEDIDA ?? "",
          homologado: r.VL_UNITARIO_HOMOLOGADO ?? "",
          resultado: r.TP_RESULTADO_ITEM ?? "",
          bdiEstimado: r.PC_BDI_ESTIMADO ?? "",
          bdiHomologado: r.PC_BDI_HOMOLOGADO ?? "",
        };
        const key = comparableKey(i);
        if (!key || !allKeys.has(key)) continue;
        const proc = `${r.CD_ORGAO}|${licitacaoKey(r)}`;
        const list = samples.get(key) ?? [];
        list.push({
          agencyCode: r.CD_ORGAO,
          year,
          procurement: `${r.CD_TIPO_MODALIDADE} ${r.NR_LICITACAO}/${r.ANO_LICITACAO}`,
          unitPrice: num(i.homologado)!,
          quantity: num(r.QT_ITENS),
          url: proc,
        });
        samples.set(key, list);
        needed.add(proc);
      }
      readYears.push(fy);
      // Nome do órgão e link do LicitaCon Cidadão de cada compra usada.
      if (lic && needed.size > 0) {
        for await (const r of csvRows(zipTableLines(ctx.fetch, url, lic))) {
          const proc = `${r.CD_ORGAO}|${licitacaoKey(r)}`;
          if (!needed.has(proc)) continue;
          const link = r.LINK_LICITACON_CIDADAO?.trim();
          links.set(proc, {
            url: link && /^https:\/\//i.test(link) ? link : null,
            name: r.NM_ORGAO?.trim() || null,
          });
        }
      }
    }
    if (readYears.length === 0) {
      throw new Error(`LicitaCon preços: nenhum consolidado lido. ${warnings.join(" ")}`);
    }

    // 3. Um registro por item de Gravataí e ano de referência, com as amostras do ano e do anterior.
    const records: CollectedRecord<PriceReferenceData>[] = [];
    for (const [year, keys] of wanted) {
      for (const [key, info] of keys) {
        const pool = (samples.get(key) ?? [])
          .filter((s) => s.year === year || s.year === year - 1)
          .slice(0, MAX_SAMPLES)
          .map((s) => {
            const l = links.get(s.url ?? "");
            return { ...s, agencyName: l?.name ?? null, url: l?.url ?? null };
          });
        if (pool.length === 0) continue;
        const id = createHash("sha256").update(key).digest("hex").slice(0, 20);
        records.push({
          externalId: `licitacon-preco:${year}:${id}`,
          url: PRICE_SOURCE.datasetUrl(year),
          title: `Referência de preço ${year}: ${info.description.slice(0, 80)}`,
          data: {
            priceKey: key,
            year,
            description: info.description,
            unit: info.unit,
            samples: pool,
            sourceYears: readYears.filter((y) => y === year || y === year - 1),
            method: PRICE_METHOD_VERSION,
          },
        });
      }
    }
    return { records, nextCursor: null, warnings };
  },
};
