/**
 * Interpretação mínima de robots.txt (RFC 9309): grupos por user-agent, Allow/Disallow
 * por prefixo, vence a regra mais longa; em empate, Allow. Curingas "*" e "$" suportados.
 */
export interface RobotsRules {
  allow: string[];
  disallow: string[];
  crawlDelay?: number;
  sitemaps: string[];
}

export function parseRobots(text: string, userAgent: string): RobotsRules {
  const ua = userAgent.toLowerCase();
  const groups: { agents: string[]; allow: string[]; disallow: string[]; delay?: number }[] = [];
  const sitemaps: string[] = [];
  let current: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const rawLine of text.split(/\r?\n/)) {
    const line = rawLine.replace(/#.*/, "").trim();
    if (!line) continue;
    const idx = line.indexOf(":");
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key === "user-agent") {
      if (!current || !lastWasAgent) {
        current = { agents: [], allow: [], disallow: [] };
        groups.push(current);
      }
      current.agents.push(value.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (key === "sitemap") sitemaps.push(value);
    if (!current) continue;
    if (key === "allow" && value) current.allow.push(value);
    else if (key === "disallow" && value) current.disallow.push(value);
    else if (key === "crawl-delay" && Number.isFinite(Number(value))) current.delay = Number(value);
  }
  const specific = groups.filter((g) => g.agents.some((a) => a !== "*" && ua.includes(a)));
  const chosen = specific.length ? specific : groups.filter((g) => g.agents.includes("*"));
  return {
    allow: chosen.flatMap((g) => g.allow),
    disallow: chosen.flatMap((g) => g.disallow),
    crawlDelay: chosen.find((g) => g.delay !== undefined)?.delay,
    sitemaps,
  };
}

function toRegex(raw: string) {
  // Regras sem "/" inicial (ex.: "rot=") não seguem a RFC; por prudência valem em qualquer ponto do caminho.
  const pattern = raw.startsWith("/") || raw.startsWith("*") ? raw : `*${raw}`;
  const anchored = pattern.endsWith("$");
  const body = (anchored ? pattern.slice(0, -1) : pattern)
    .split("*")
    .map((p) => p.replace(/[.+?^${}()|[\]\\]/g, "\\$&"))
    .join(".*");
  return new RegExp(`^${body}${anchored ? "$" : ""}`);
}

export function isAllowed(rules: RobotsRules, pathWithQuery: string): boolean {
  let best: { len: number; allow: boolean } | null = null;
  for (const [list, allow] of [
    [rules.allow, true],
    [rules.disallow, false],
  ] as const) {
    for (const p of list) {
      if (toRegex(p).test(pathWithQuery)) {
        if (!best || p.length > best.len || (p.length === best.len && allow))
          best = { len: p.length, allow };
      }
    }
  }
  return best ? best.allow : true;
}
