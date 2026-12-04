import "server-only";
import data from "@/data/planta-2027.json";

/**
 * Busca por rua na Planta Genérica de Valores de 2027 (Tabela XV da LC nº 16/2026). O arquivo é gerado
 * por `pnpm planta:converter` a partir do Diário Oficial nº 155 e fica só no servidor.
 */
export interface PlantaTrechoView {
  secao: number;
  lado: "D" | "E";
  ufm: string;
}
export interface PlantaRuaView {
  codigo: string;
  nome: string;
  bairro: string;
  trechos: PlantaTrechoView[];
  min: string;
  max: string;
}

type Raw = {
  totalTrechos: number;
  bairros: string[];
  logradouros: [string, string, string, [number, "D" | "E", number, string][]][];
};
const planta = data as unknown as Raw;

export const PLANTA_TOTAL = {
  trechos: planta.totalTrechos,
  logradouros: planta.logradouros.length,
  bairros: planta.bairros.length,
};

export const normalizar = (s: string) =>
  s
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toUpperCase()
    .replace(/[^A-Z0-9 ]+/g, " ")
    .replace(/\s+/g, " ")
    .trim();

const TIPOS: Record<string, string> = { R: "RUA", AV: "AVENIDA", TV: "TRAVESSA", EST: "ESTRADA" };
const STOP = new Set(["DE", "DA", "DO", "DAS", "DOS", "E"]);

/** Um item por logradouro e bairro, para a pessoa achar o próprio trecho. */
const INDEX = planta.logradouros.flatMap(([codigo, tipo, nome, trechos]) => {
  const porBairro = new Map<number, PlantaTrechoView[]>();
  for (const [secao, lado, b, ufm] of trechos) {
    const list = porBairro.get(b) ?? [];
    list.push({ secao, lado, ufm });
    porBairro.set(b, list);
  }
  return [...porBairro.entries()].map(([b, list]) => {
    const bairro = planta.bairros[b]!;
    const sorted = [...list].sort((x, y) => x.secao - y.secao || x.lado.localeCompare(y.lado));
    const vals = list.map((t) => Number(t.ufm));
    const min = list.find((t) => Number(t.ufm) === Math.min(...vals))!.ufm;
    const max = list.find((t) => Number(t.ufm) === Math.max(...vals))!.ufm;
    return {
      key: normalizar(`${tipo} ${nome} ${bairro}`),
      nomeKey: normalizar(nome),
      view: { codigo, nome: `${tipo} ${nome}`, bairro, trechos: sorted, min, max } as PlantaRuaView,
    };
  });
});

export function buscarRua(q: string, limit = 20): { total: number; ruas: PlantaRuaView[] } {
  const tokens = normalizar(q)
    .split(" ")
    .map((t) => TIPOS[t] ?? t)
    .filter((t) => t && !STOP.has(t));
  if (!tokens.length) return { total: 0, ruas: [] };
  const words = (k: string) => ` ${k} `;
  const hits = INDEX.filter((i) =>
    tokens.every((t) => (t.length < 3 ? words(i.key).includes(` ${t} `) : i.key.includes(t))),
  );
  const first = tokens.join(" ");
  hits.sort(
    (a, b) =>
      Number(!a.nomeKey.startsWith(first)) - Number(!b.nomeKey.startsWith(first)) ||
      a.view.nome.localeCompare(b.view.nome, "pt-BR") ||
      a.view.bairro.localeCompare(b.view.bairro, "pt-BR"),
  );
  return { total: hits.length, ruas: hits.slice(0, limit).map((h) => h.view) };
}
