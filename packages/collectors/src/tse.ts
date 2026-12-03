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

/** Situação de totalização em texto legível; "QP" é o quociente partidário. */
export function tseResultLabel(raw: string): string {
  const label = titleCasePtBr(raw.trim());
  return label.replace(/\bQp\b/, "quociente partidário").replace(/\bPor\b/g, "por");
}

const OFFICES: Record<string, "MAYOR" | "VICE_MAYOR" | "COUNCILOR"> = {
  PREFEITO: "MAYOR",
  "VICE-PREFEITO": "VICE_MAYOR",
  VEREADOR: "COUNCILOR",
};

/** Colunas opcionais do arquivo de candidatos: usadas se existirem. */
const TSE_OPTIONAL_COLUMNS = ["NR_CANDIDATO"] as const;

/** Arquivo votacao_candidato_munzona_<ANO>_<UF>.csv (votos nominais por município e zona). */
export const TSE_VOTES_COLUMNS = ["SQ_CANDIDATO", "NR_TURNO", "QT_VOTOS_NOMINAIS"] as const;
/** Arquivo bem_candidato_<ANO>_<UF>.csv (bens declarados à Justiça Eleitoral). */
export const TSE_ASSETS_COLUMNS = ["SQ_CANDIDATO", "VR_BEM_CANDIDATO"] as const;

function readHeader<C extends string>(line: string, required: readonly C[]): Record<C, number> {
  const cols = parseTseLine(line.replace(/^\uFEFF/, "")).map((c) => c.trim().toUpperCase());
  const missing = required.filter((c) => !cols.includes(c));
  if (missing.length) throw new TseHeaderError(missing);
  return Object.fromEntries(required.map((c) => [c, cols.indexOf(c)])) as Record<C, number>;
}

/**
 * Soma os votos nominais de cada candidato, por turno, no arquivo de votação por município
 * e zona. O SQ_CANDIDATO identifica a candidatura, então basta filtrar pelos eleitos.
 */
export class TseVotesAggregator {
  private index: Record<(typeof TSE_VOTES_COLUMNS)[number], number> | null = null;
  private readonly byTurn = new Map<string, Map<number, number>>();
  public rowsMatched = 0;

  constructor(private readonly candidateIds: ReadonlySet<string>) {}

  header(line: string) {
    this.index = readHeader(line, TSE_VOTES_COLUMNS);
  }

  row(line: string) {
    if (!this.index) throw new Error("Cabeçalho não lido.");
    if (!line.trim()) return;
    const f = parseTseLine(line);
    const id = (f[this.index.SQ_CANDIDATO] ?? "").trim();
    if (!this.candidateIds.has(id)) return;
    const turn = Number((f[this.index.NR_TURNO] ?? "").trim());
    const votes = Number((f[this.index.QT_VOTOS_NOMINAIS] ?? "").trim());
    if (!Number.isInteger(turn) || !Number.isInteger(votes) || votes < 0) return;
    this.rowsMatched++;
    const turns = this.byTurn.get(id) ?? new Map<number, number>();
    turns.set(turn, (turns.get(turn) ?? 0) + votes);
    this.byTurn.set(id, turns);
  }

  /** Votos no turno que definiu o resultado (o último disputado pelo candidato). */
  result(): Map<string, { turn: number; votes: number }> {
    const out = new Map<string, { turn: number; votes: number }>();
    for (const [id, turns] of this.byTurn) {
      const turn = Math.max(...turns.keys());
      out.set(id, { turn, votes: turns.get(turn)! });
    }
    return out;
  }
}

/** Valor em reais no padrão do TSE ("1234,56" ou "1.234,56") → centavos; null se inválido. */
export function parseTseMoneyCents(raw: string): number | null {
  const s = raw.trim().replace(/\./g, "").replace(",", ".");
  if (!/^\d+(\.\d{1,2})?$/.test(s)) return null;
  return Math.round(Number(s) * 100);
}

/** Soma o valor e conta os bens declarados por candidato. Não guarda a descrição dos bens. */
export class TseAssetsAggregator {
  private index: Record<(typeof TSE_ASSETS_COLUMNS)[number], number> | null = null;
  private readonly totals = new Map<string, { cents: number; count: number }>();
  public rowsMatched = 0;
  public rowsInvalid = 0;

  constructor(private readonly candidateIds: ReadonlySet<string>) {}

  header(line: string) {
    this.index = readHeader(line, TSE_ASSETS_COLUMNS);
  }

  row(line: string) {
    if (!this.index) throw new Error("Cabeçalho não lido.");
    if (!line.trim()) return;
    const f = parseTseLine(line);
    const id = (f[this.index.SQ_CANDIDATO] ?? "").trim();
    if (!this.candidateIds.has(id)) return;
    const cents = parseTseMoneyCents(f[this.index.VR_BEM_CANDIDATO] ?? "");
    if (cents === null) {
      this.rowsInvalid++;
      return;
    }
    this.rowsMatched++;
    const t = this.totals.get(id) ?? { cents: 0, count: 0 };
    t.cents += cents;
    t.count += 1;
    this.totals.set(id, t);
  }

  result(): Map<string, { total: string; count: number }> {
    const out = new Map<string, { total: string; count: number }>();
    for (const [id, t] of this.totals) {
      out.set(id, { total: (t.cents / 100).toFixed(2), count: t.count });
    }
    return out;
  }
}

export interface TseElectionExtras {
  votes?: Map<string, { turn: number; votes: number }>;
  votesSourceUrl?: string;
  assets?: Map<string, { total: string; count: number }>;
  assetsSourceUrl?: string;
}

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
  private numberIndex = -1;
  private readonly numbers = new Map<string, string>();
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
    this.numberIndex = cols.indexOf(TSE_OPTIONAL_COLUMNS[0]);
  }

  /** SQ_CANDIDATO dos eleitos do município, para filtrar os arquivos de votos e de bens. */
  electedIds(): Set<string> {
    return new Set(this.elected.keys());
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
    if (this.numberIndex >= 0) {
      this.numbers.set(get("SQ_CANDIDATO"), (f[this.numberIndex] ?? "").trim());
    }
  }

  private election(
    r: Record<Col, string>,
    office: "MAYOR" | "VICE_MAYOR" | "COUNCILOR",
    party: string,
    extras: TseElectionExtras,
  ) {
    const id = r.SQ_CANDIDATO;
    const number = this.numbers.get(id);
    const v = extras.votes?.get(id);
    const a = extras.assets?.get(id);
    return {
      year: this.opts.year,
      office,
      turn: v?.turn ?? 1,
      ...(number && /^\d{2,5}$/.test(number) ? { candidateNumber: number } : {}),
      party,
      result: tseResultLabel(r.DS_SIT_TOT_TURNO),
      ...(v ? { votes: v.votes, votesSourceUrl: extras.votesSourceUrl } : {}),
      ...(/^\d{1,20}$/.test(id) ? { tseCandidateId: id } : {}),
      ...(a
        ? {
            declaredAssetsTotal: a.total,
            declaredAssetsCount: a.count,
            assetsSourceUrl: extras.assetsSourceUrl,
          }
        : {}),
      sourceUrl: this.opts.sourceUrl,
    };
  }

  result(extras: TseElectionExtras = {}): {
    data: LegislativeImportInput;
    summary: Record<string, number>;
  } {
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
            // A nota aparece na página pública: só o fato. A conferência do exercício é feita na revisão.
            note: `Eleito(a) em ${this.opts.year}`,
            sourceUrl: this.opts.sourceUrl,
          },
        ],
        elections: [this.election(r, office, acronym, extras)],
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

/**
 * Liga arquivos de foto de candidatura aos candidatos pelo número sequencial (SQ_CANDIDATO).
 * Vale o arquivo de imagem cujo nome traz exatamente esse número como sequência de dígitos, seja
 * qual for o prefixo ou o sufixo que o TSE use no nome. Havendo mais de um, fica o primeiro em
 * ordem alfabética, para o resultado não depender da ordem de leitura da pasta.
 */
export function matchTsePhotoFiles(files: string[], candidateIds: string[]): Map<string, string> {
  const wanted = new Set(candidateIds);
  const found = new Map<string, string>();
  for (const file of [...files].sort()) {
    const base = file.split(/[\\/]/).pop() ?? "";
    if (!/\.(jpe?g|png)$/i.test(base)) continue;
    for (const digits of base.match(/\d+/g) ?? []) {
      if (wanted.has(digits) && !found.has(digits)) found.set(digits, file);
    }
  }
  return found;
}
