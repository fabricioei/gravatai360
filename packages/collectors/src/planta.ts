/**
 * Tabela XV da LC nº 16/2026 (Planta Genérica de Valores de Terrenos, preço do m² em UFM), publicada
 * no Anexo I do Diário Oficial do Município nº 155, de 03/12/2026 (páginas 30 a 502).
 *
 * Entrada: o texto do PDF extraído página a página (pypdf ou pdftotext), com marcadores
 * "===== PAGINA N =====". Cada linha da tabela tem:
 *   Distrito Setor Cód.Logr. Tipo Nome-do-logradouro Seção Lado Bairro Valor-m²(UFM)
 * Nomes e bairros longos quebram em 2 ou 3 linhas; a linha termina sempre no valor (\d+,\d{4}).
 */
export interface PlantaTrecho {
  distrito: string;
  setor: string;
  codigo: string;
  tipo: string;
  nome: string;
  secao: number;
  lado: "D" | "E";
  bairro: string;
  /** Preço do m² em UFM, com ponto decimal e 4 casas (ex.: "108.2161"). */
  ufm: string;
}

export interface PlantaParse {
  trechos: PlantaTrecho[];
  recusadas: string[];
}

const NOISE =
  /^(ESTE DOCUMENTO|Distrito Setor|\(UFM\)|Rio Grande do Sul,|ANEXO I\b|Lei Complementar nº 16|TABELA XV|PLANTA GEN|QUADRADO DE)/;
const ROW = /^(\d{2}) (\d{2}) (\d+) (\S+) (.+) (\d+) ([DE]) (.+?) (\d+),(\d{4})$/;

export function parsePlantaTabelaXV(text: string, pages = { from: 30, to: 502 }): PlantaParse {
  const trechos: PlantaTrecho[] = [];
  const recusadas: string[] = [];
  let inside = false;
  let buf: string[] = [];
  for (const raw of text.split(/\r?\n/)) {
    const page = /^===== PAGINA (\d+) =====/.exec(raw);
    if (page) {
      const n = Number(page[1]);
      inside = n >= pages.from && n <= pages.to;
      continue;
    }
    if (!inside) continue;
    const line = raw.trim();
    if (NOISE.test(line)) continue;
    if (!buf.length && (line === "" || /^\d+$/.test(line))) continue;
    buf.push(line);
    const joined = buf.join(" ").replace(/\s+/g, " ").trim();
    if (!/\d+,\d{4}$/.test(joined)) continue;
    buf = [];
    const m = ROW.exec(joined);
    if (!m) {
      recusadas.push(joined);
      continue;
    }
    trechos.push({
      distrito: m[1]!,
      setor: m[2]!,
      codigo: m[3]!,
      tipo: m[4]!,
      nome: m[5]!,
      secao: Number(m[6]),
      lado: m[7] as "D" | "E",
      bairro: m[8]!,
      ufm: `${m[9]}.${m[10]}`,
    });
  }
  if (buf.join("").trim()) recusadas.push(buf.join(" "));
  return { trechos, recusadas };
}

/** Formato compacto guardado no site: um logradouro por item, com os trechos. */
export interface PlantaArquivo {
  formato: "g360.planta/v1";
  lei: string;
  fonte: string;
  totalTrechos: number;
  bairros: string[];
  /** [código, tipo, nome, trechos: [seção, lado, índice do bairro, UFM]] */
  logradouros: [string, string, string, [number, "D" | "E", number, string][]][];
}

export function plantaArquivo(trechos: PlantaTrecho[], lei: string, fonte: string): PlantaArquivo {
  const bairros = [...new Set(trechos.map((t) => t.bairro))].sort((a, b) =>
    a.localeCompare(b, "pt-BR"),
  );
  const idx = new Map(bairros.map((b, i) => [b, i]));
  const byCode = new Map<string, PlantaArquivo["logradouros"][number]>();
  for (const t of trechos) {
    let l = byCode.get(t.codigo);
    if (!l) {
      l = [t.codigo, t.tipo, t.nome, []];
      byCode.set(t.codigo, l);
    }
    l[3].push([t.secao, t.lado, idx.get(t.bairro)!, t.ufm]);
  }
  return {
    formato: "g360.planta/v1",
    lei,
    fonte,
    totalTrechos: trechos.length,
    bairros,
    logradouros: [...byCode.values()],
  };
}
