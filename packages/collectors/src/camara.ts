import { slugify, type LegislativeImportInput } from "@g360/shared";

/**
 * Sessões da Câmara Municipal de Gravataí (https://www.cmgravatai.rs.gov.br/sessoes).
 *
 * O site usa verificação anti-robô (Cloudflare Turnstile) e o robots.txt proíbe `/documento` e
 * `/documentos`. Por isso NÃO há coleta automática: as páginas de sessão (permitidas) são lidas
 * com uma pessoa no navegador, e este módulo só converte o que foi lido para o formato de
 * importação manual (g360.legislativo/v1). Nada aqui faz requisição à Câmara.
 *
 * Cada sessão publica: presença, matérias apresentadas, matérias votadas (com autor, ementa e
 * resultado) e, quando houve registro, o voto de cada vereador ("como votou cada vereador").
 */
export const CAMARA_BASE_URL = "https://www.cmgravatai.rs.gov.br";

/**
 * Nome usado pela Câmara → slug do representante no portal, quando o nome parlamentar da Câmara
 * difere do nome de urna do TSE (que dá origem ao slug). Identidade conferida em 03/12/2026 na
 * página de cada vereador no site da Câmara (partido, e-mail institucional e histórico).
 */
export const CAMARA_SLUG_ALIASES: Record<string, string> = {
  tedesco: "aureo-tedesco-agropecuaria",
  "sargento-claudecir-lemes": "claudecir-lemes",
  "airton-leal-vasconcelos": "tio-airton",
};

type ImportRepresentative = NonNullable<LegislativeImportInput["representatives"]>[number];

/**
 * Vereadores em exercício que não estão no arquivo de eleitos do TSE (suplentes que assumiram).
 * Entram no arquivo só quando aparecem nas sessões, com o nome como a Câmara publica. Sem mandato:
 * a data de posse não consta das páginas lidas e não é presumida.
 */
export const CAMARA_EXTRA_REPRESENTATIVES: Record<string, ImportRepresentative> = {
  "claudio-avila": {
    slug: "claudio-avila",
    fullName: "Cláudio Roberto Pereira Ávila",
    ballotName: "Cláudio Ávila",
  },
  "beto-bacamarte": {
    slug: "beto-bacamarte",
    // A página da Câmara não traz o nome civil; fica o nome parlamentar até haver fonte.
    fullName: "Beto Bacamarte",
    ballotName: "Beto Bacamarte",
  },
};

/** Slug do representante no portal para um nome publicado pela Câmara. */
export function camaraPersonSlug(name: string): string {
  const slug = slugify((name ?? "").replace(/\s+/g, " ").trim());
  return CAMARA_SLUG_ALIASES[slug] ?? slug;
}

/** Uma matéria como aparece na página da sessão. */
export interface CamaraRawItem {
  /** Ex.: "Projeto De Lei 88/2026" ou "Emenda Modificativa 1/2026 do Projeto De Lei 88/2026". */
  title: string;
  /** Resultado como publicado ("Aprovado"); vazio quando não consta. */
  res?: string;
  authors: string[];
  /** Ementa. */
  em?: string;
  /** Caminho da página da matéria ("/documento/...-369037"). Só é usado como link. */
  doc?: string;
  /** Votos nominais: [nome, voto como publicado]. */
  votes?: [string, string][];
}

export interface CamaraRawSession {
  /** Caminho da sessão ("/sessao/reuniao-ordinaria-de-24-11-2026-4071"). */
  url: string;
  /** Data da sessão (AAAA-MM-DD). */
  date: string;
  /** Tipo como publicado ("Ordinária"). */
  kind: string;
  /** Presenças: [nome, situação como publicada]. */
  pres: [string, string][];
  /** Matérias para apresentação. */
  ap: CamaraRawItem[];
  /** Matérias para discussão e votação. */
  vt: CamaraRawItem[];
}

type Project = NonNullable<LegislativeImportInput["projects"]>[number];
type Session = NonNullable<LegislativeImportInput["sessions"]>[number];
type Vote = NonNullable<LegislativeImportInput["votes"]>[number];

const clean = (s: string | undefined) => (s ?? "").replace(/\s+/g, " ").trim();

/** "Projeto De Lei Do Executivo" → "Projeto de Lei do Executivo". */
function sentenceCase(kind: string): string {
  return kind.replace(/ (De|Do|Da|Dos|Das|A|E|Ao|À) (?=\S)/g, (m) => m.toLowerCase());
}

const PROJECT_ABBREVIATIONS: [RegExp, string][] = [
  [/^Projeto De Lei Complementar\b/i, "PLC"],
  [/^Projeto De Lei\b/i, "PL"],
  [/^Projeto De Resolução\b/i, "PR"],
  [/^Projeto De Decreto Legislativo\b/i, "PDL"],
];

function abbreviateProject(ref: string): string {
  for (const [re, short] of PROJECT_ABBREVIATIONS) if (re.test(ref)) return ref.replace(re, short);
  return ref;
}

/**
 * Separa tipo, número e ano do título. Emenda ou mensagem "do Projeto X" recebe o projeto no tipo,
 * porque a numeração dela recomeça a cada projeto.
 */
export function parseCamaraTitle(
  title: string,
): { kind: string; number: number; year: number } | null {
  const m = clean(title).match(/^(.+?) (\d+)\/(\d{4})(?: d[oa] (.+))?$/);
  if (!m) return null;
  let kind = sentenceCase(m[4] ? `${m[1]} (${m[4]})` : m[1]!);
  // Tipo longo demais (ex.: "Pedido de Urgência do Executivo" de um "Projeto de Lei do Executivo"):
  // abrevia só o projeto entre parênteses, para caber no limite sem mudar os tipos que já cabem.
  if (kind.length > 60 && m[4]) kind = sentenceCase(`${m[1]} (${abbreviateProject(m[4])})`);
  const number = Number(m[2]);
  if (kind.length > 60 || number < 1) return null;
  return { kind, number, year: Number(m[3]) };
}

const STAGES: [RegExp, Project["stage"]][] = [
  [/^aprovad/i, "APPROVED"],
  [/^(rejeitad|reprovad)/i, "REJECTED"],
  [/^retirad/i, "WITHDRAWN"],
  [/^arquivad/i, "ARCHIVED"],
];
const STAGE_RANK: Record<string, number> = { FILED: 0 };

function stageOf(res: string): Project["stage"] {
  return STAGES.find(([re]) => re.test(res))?.[1] ?? "FILED";
}

/** Voto como publicado → opção do portal. `null` = rótulo desconhecido (não é presumido). */
export function parseCamaraVote(label: string, absent: boolean): Vote["choice"] | null {
  const l = clean(label).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
  if (l === "favoravel") return "YES";
  if (l === "contrario" || l === "contra") return "NO";
  if (l === "abstencao") return "ABSTENTION";
  if (l === "impedido") return "IMPEDED";
  if (l === "ausente") return "ABSENT";
  // "não votou" não diz o motivo: ausente se a presença da sessão diz isso; senão, indisponível.
  if (l === "nao votou") return absent ? "ABSENT" : "UNAVAILABLE";
  return null;
}

/** Escolhas que são voto dado (não ausência nem "não votou"). */
const VOTED = new Set<Vote["choice"]>(["YES", "NO", "ABSTENTION"]);

export interface CamaraConversion {
  data: LegislativeImportInput;
  /** O que ficou de fora e por quê. */
  warnings: string[];
}

/** Converte sessões lidas no site da Câmara para o formato de importação. */
export function camaraSessionsToImport(
  raw: CamaraRawSession[],
  retrievedAt: string,
): CamaraConversion {
  const warnings: string[] = [];
  // Só quem aparece como vereador (presença ou voto) vira referência a representante;
  // "Poder Executivo", "Mesa Diretora" e outras origens ficam só como nome do autor.
  const people = new Set<string>();
  for (const s of raw) {
    for (const [name] of s.pres) people.add(camaraPersonSlug(name));
    for (const it of s.vt) for (const [name] of it.votes ?? []) people.add(camaraPersonSlug(name));
  }
  people.delete("");

  const projects = new Map<string, Project>();
  const sessions: Session[] = [];
  const votes: Vote[] = [];
  // Posição de cada voto (matéria|vereador|dia) em `votes`, para tratar registro repetido.
  const voteAt = new Map<string, number>();

  const project = (it: CamaraRawItem, where: string): string | null => {
    const id = it.doc?.match(/-(\d+)$/)?.[1];
    const t = parseCamaraTitle(it.title);
    const summary = clean(it.em);
    if (!id || !t || !summary) {
      warnings.push(
        `${where}: matéria "${clean(it.title)}" sem número, link ou ementa; não entrou.`,
      );
      return null;
    }
    const externalId = `cmg-doc-${id}`;
    const stage = stageOf(clean(it.res));
    const prev = projects.get(externalId);
    if (prev) {
      if ((STAGE_RANK[stage] ?? 1) > (STAGE_RANK[prev.stage] ?? 1)) prev.stage = stage;
      return externalId;
    }
    projects.set(externalId, {
      externalId,
      ...t,
      summary,
      stage,
      sourceUrl: `${CAMARA_BASE_URL}${it.doc}`,
      authors: [...new Set(it.authors.map(clean).filter(Boolean))].map((name) => {
        const slug = camaraPersonSlug(name);
        return people.has(slug) ? { name, representative: slug } : { name };
      }),
    });
    return externalId;
  };

  for (const s of [...raw].sort((a, b) => a.date.localeCompare(b.date))) {
    const sid = s.url.match(/-(\d+)$/)?.[1];
    if (!sid || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
      warnings.push(`Sessão ${s.url}: sem identificador ou data; não entrou.`);
      continue;
    }
    const where = `Sessão de ${s.date}`;
    const externalId = `cmg-sessao-${sid}`;
    const sourceUrl = `${CAMARA_BASE_URL}${s.url}`;
    const absent = new Set<string>();
    const attendance: NonNullable<Session["attendance"]> = [];
    for (const [nameRaw, statusRaw] of s.pres) {
      const slug = camaraPersonSlug(nameRaw);
      const status = clean(statusRaw);
      if (!slug || !status) {
        warnings.push(`${where}: presença de "${clean(nameRaw)}" sem situação; não entrou.`);
        continue;
      }
      const present = /^presente/i.test(status);
      if (!present) absent.add(slug);
      // "Ausente" sozinho não é justificativa; "Ausência justificada" e afins ficam como publicados.
      attendance.push({
        representative: slug,
        present,
        ...(present || /^ausente$/i.test(status) ? {} : { justification: status }),
      });
    }
    sessions.push({ externalId, kind: clean(s.kind), date: s.date, sourceUrl, attendance });

    for (const it of s.ap) project(it, where);
    for (const it of s.vt) {
      const pid = project(it, where);
      if (!pid) continue;
      for (const [nameRaw, label] of it.votes ?? []) {
        const slug = camaraPersonSlug(nameRaw);
        const choice = parseCamaraVote(label, absent.has(slug));
        if (!slug || !choice) {
          warnings.push(
            `${where}: voto "${clean(label)}" de "${clean(nameRaw)}" em ${clean(it.title)} não reconhecido; não entrou.`,
          );
          continue;
        }
        const key = `${pid}|${slug}|${s.date}`;
        const vote: Vote = {
          project: pid,
          session: externalId,
          representative: slug,
          choice,
          ...(clean(it.res) ? { result: clean(it.res) } : {}),
          votedAt: s.date,
          sourceUrl,
        };
        const at = voteAt.get(key);
        if (at !== undefined) {
          // A mesma matéria pode aparecer duas vezes na sessão (ex.: "Prejudicado" sem votos e depois
          // "Aprovado" com o voto nominal). Fica o registro que traz voto de verdade.
          const replace = !VOTED.has(votes[at]!.choice) && VOTED.has(choice);
          if (replace) votes[at] = vote;
          warnings.push(
            `${where}: segundo registro de voto de "${clean(nameRaw)}" em ${clean(it.title)} no mesmo dia; ${
              replace ? "ficou o segundo, que traz o voto" : "ficou só o primeiro"
            }.`,
          );
          continue;
        }
        voteAt.set(key, votes.length);
        votes.push(vote);
      }
    }
  }

  return {
    data: {
      format: "g360.legislativo/v1",
      source: {
        description:
          "Sessões da Câmara Municipal de Gravataí: presença, matérias, resultado e voto nominal, lidos nas páginas públicas de cada sessão.",
        url: `${CAMARA_BASE_URL}/sessoes`,
        retrievedAt,
      },
      representatives: Object.entries(CAMARA_EXTRA_REPRESENTATIVES)
        .filter(([slug]) => people.has(slug))
        .map(([, r]) => r),
      projects: [...projects.values()],
      sessions,
      votes,
    },
    warnings,
  };
}
