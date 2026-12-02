/** Extração leve de links e título de HTML (sem dependências; suficiente para sondagem). */

const ENTITIES: Record<string, string> = {
  amp: "&",
  quot: '"',
  apos: "'",
  lt: "<",
  gt: ">",
  nbsp: " ",
};

export function decodeEntities(s: string): string {
  return s.replace(/&(#x?[0-9a-f]+|[a-z]+);/gi, (m, e: string) => {
    if (e[0] === "#") {
      const code =
        e[1]?.toLowerCase() === "x" ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10);
      return Number.isFinite(code) ? String.fromCodePoint(code) : m;
    }
    return ENTITIES[e.toLowerCase()] ?? m;
  });
}

export function extractTitle(html: string): string | null {
  const m = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(html);
  return m ? decodeEntities(m[1]!.replace(/\s+/g, " ").trim()) || null : null;
}

export interface PageLink {
  url: string;
  text: string;
}

/** Links absolutos (http/https) de <a href>, <link href>, <iframe src> e <form action>. */
export function extractLinks(html: string, baseUrl: string): PageLink[] {
  const out = new Map<string, PageLink>();
  const lower = html.toLowerCase();
  const re =
    /<(a|link|iframe|form)\b[^>]*?\b(href|src|action)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))[^>]*>/gi;
  let m: RegExpExecArray | null;
  while ((m = re.exec(html))) {
    const raw = decodeEntities((m[3] ?? m[4] ?? m[5] ?? "").trim());
    if (!raw || /^(javascript|mailto|tel|data):/i.test(raw) || raw.startsWith("#")) continue;
    let abs: URL;
    try {
      abs = new URL(raw, baseUrl);
    } catch {
      continue;
    }
    if (!/^https?:$/.test(abs.protocol)) continue;
    abs.hash = "";
    let inner = "";
    if (m[1]!.toLowerCase() === "a") {
      const end = lower.indexOf("</a>", re.lastIndex);
      if (end >= 0 && end - re.lastIndex < 600) inner = html.slice(re.lastIndex, end);
    }
    const text = decodeEntities(
      inner
        .replace(/<[^>]+>/g, " ")
        .replace(/\s+/g, " ")
        .trim(),
    ).slice(0, 120);
    const key = abs.toString();
    if (!out.has(key) || (!out.get(key)!.text && text)) out.set(key, { url: key, text });
  }
  return [...out.values()];
}

/** Arquivos estruturados ou documentos citados na página. */
export function fileKind(url: string): string | null {
  const m = /\.(json|csv|xml|xlsx?|ods|zip|pdf|rss|atom)(?:$|\?)/i.exec(
    new URL(url).pathname + new URL(url).search,
  );
  return m ? m[1]!.toLowerCase() : null;
}
