import { slugify, type LegislativeImportInput } from "@g360/shared";

/**
 * Conversão do arquivo de candidatos do TSE (consulta_cand_<ANO>_<UF>.csv, Portal de Dados
 * Abertos) para o formato de importação g360.legislativo/v1, apenas com os ELEITOS do município.
 *
 * O arquivo é baixado manualmente no portal do TSE. Antes de converter, o cabeçalho é
 * conferido: se alguma coluna esperada não existir, a conversão para com a lista do que falta,
 * em vez de adivinhar o formato.
 */
export const TSE_REQUIRED_COLUMNS = [
  "ANO_ELEICAO",
  "SG_UF",
  "NM_UE",
  "DS_CARGO",
  "SQ_CANDIDATO",
  "NM_CANDIDATO",
  "NM_URNA_CANDIDATO",
  "NR_PARTIDO",
  "SG_PARTIDO",
  "NM_PARTIDO",
  "DS_SIT_TOT_TURNO",
] as const;
type Col = (typeof TSE_REQUIRED_COLUMNS)[number];

/** Uma linha CSV no padrão do TSE: separador ";", campos entre aspas duplas ("" escapa aspas). */
export function parseTseLine(line: string): string[] {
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
    } else if (ch === '"') quoted = true;
    else if (ch === ";") {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").toUpperCase().trim();

/** Nome em caixa alta do TSE → forma legível (preposições em minúsculas). */
export function titleCasePtBr(s: string): string {
  const small = new Set(["da", "das", "de", "do", "dos", "e"]);
  return s
    .toLocaleLowerCase("pt-BR")
    .split(/\s+/)
    .filter(Boolean)
    .map((w, i) => (i > 0 && small.has(w) ? w : w[0]!.toLocaleUpperCase("pt-BR") + w.slice(1)))
    .join(" ");
}

const OFFICES: Record<string, "MAYOR" | "VICE_MAYOR" | "COUNCILOR"> = {
  PREFEITO: "MAYOR",
  "VICE-PREFEITO": "VICE_MAYOR",
  VEREADOR: "COUNCILOR",
};

export interface TseConversionOptions {
  year: number;
  uf: string;
  municipality: string; // como aparece em NM_UE (ex.: GRAVATAÍ)
  sourceUrl: string; // página do conjunto de dados no portal do TSE onde o arquivo foi baixado
  termStart: string; // AAAA-MM-DD
  termEnd: string;
}

export class TseHeaderError extends Error {
  constructor(public readonly missing: string[]) {
    super(`Colunas ausentes no arquivo do TSE: ${missing.join(", ")}`);
  }
}

export class TseCandidateCollector {
  private index: Record<Col, number> | null = null;
  private readonly elected = new Map<string, Record<Col, string>>();
  public rowsRead = 0;
  public rowsMatched = 0;

  constructor(private readonly opts: TseConversionOptions) {}

  header(line: string) {
    const cols = parseTseLine(line.replace(/^\uFEFF/, "")).map((c) => c.trim().toUpperCase());
    const missing = TSE_REQUIRED_COLUMNS.filter((c) => !cols.includes(c));
    if (missing.length) throw new TseHeaderError(missing);
    this.index = Object.fromEntries(
      TSE_REQUIRED_COLUMNS.map((c) => [c, cols.indexOf(c)]),
    ) as Record<Col, number>;
  }

  row(line: string) {
    if (!this.index) throw new Error("Cabeçalho não lido.");
    if (!line.trim()) return;
    this.rowsRead++;
    const f = parseTseLine(line);
    const get = (c: Col) => (f[this.index![c]] ?? "").trim();
    if (Number(get("ANO_ELEICAO")) !== this.opts.year) return;
    if (norm(get("SG_UF")) !== norm(this.opts.uf)) return;
    if (norm(get("NM_UE")) !== norm(this.opts.municipality)) return;
    if (!(norm(get("DS_CARGO")) in OFFICES)) return;
    this.rowsMatched++;
    if (!norm(get("DS_SIT_TOT_TURNO")).startsWith("ELEITO")) return;
    const rec = Object.fromEntries(TSE_REQUIRED_COLUMNS.map((c) => [c, get(c)])) as Record<
      Col,
      string
    >;
    this.elected.set(get("SQ_CANDIDATO"), rec);
  }

  result(): { data: LegislativeImportInput; summary: Record<string, number> } {
    const parties = new Map<string, { acronym: string; name: string; tseNumber?: number }>();
    const reps: NonNullable<LegislativeImportInput["representatives"]> = [];
    const usedSlugs = new Set<string>();
    const summary: Record<string, number> = { MAYOR: 0, VICE_MAYOR: 0, COUNCILOR: 0 };
    const sorted = [...this.elected.values()].sort((a, b) =>
      a.NM_URNA_CANDIDATO.localeCompare(b.NM_URNA_CANDIDATO, "pt-BR"),
    );
    for (const r of sorted) {
      const office = OFFICES[norm(r.DS_CARGO)]!;
      summary[office]!++;
      const acronym = r.SG_PARTIDO.toUpperCase();
      const nr = Number(r.NR_PARTIDO);
      parties.set(acronym, {
        acronym,
        name: titleCasePtBr(r.NM_PARTIDO),
        ...(Number.isInteger(nr) && nr > 0 && nr <= 99 ? { tseNumber: nr } : {}),
      });
      const ballotName = titleCasePtBr(r.NM_URNA_CANDIDATO);
      let slug = slugify(ballotName);
      if (usedSlugs.has(slug)) slug = slugify(`${ballotName} ${r.SQ_CANDIDATO}`);
      usedSlugs.add(slug);
      reps.push({
        slug,
        fullName: titleCasePtBr(r.NM_CANDIDATO),
        ballotName,
        terms: [
          {
            office,
            party: acronym,
            startDate: this.opts.termStart,
            endDate: this.opts.termEnd,
            isActive: true,
            note: `Eleito(a) em ${this.opts.year} (${r.DS_SIT_TOT_TURNO.toLowerCase()}, TSE). Confirmar exercício na Câmara/Prefeitura antes de publicar.`,
            sourceUrl: this.opts.sourceUrl,
          },
        ],
      });
    }
    return {
      data: {
        format: "g360.legislativo/v1",
        source: {
          description: `TSE — candidatos eleitos em ${this.opts.year} em ${titleCasePtBr(this.opts.municipality)}/${this.opts.uf.toUpperCase()}`,
          url: this.opts.sourceUrl,
          retrievedAt: new Date().toISOString(),
        },
        parties: [...parties.values()].sort((a, b) => a.acronym.localeCompare(b.acronym)),
        representatives: reps,
      },
      summary,
    };
  }
}
