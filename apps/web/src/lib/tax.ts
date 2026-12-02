import "server-only";
import { prisma } from "@g360/database";
import { parseIptuRule, type IptuRule } from "@g360/shared";
import { getMunicipality } from "./data";

/** Regra de IPTU publicada mais recente (revisada por humano). Revalida o formato ao ler. */
export async function getPublishedIptuRule(): Promise<{
  id: string;
  fiscalYear: number;
  version: number;
  rule: IptuRule;
  updatedAt: Date;
} | null> {
  const m = await getMunicipality();
  if (!m) return null;
  const r = await prisma.taxRule.findFirst({
    where: { municipalityId: m.id, tax: "IPTU", status: "PUBLISHED" },
    orderBy: [{ fiscalYear: "desc" }, { version: "desc" }],
  });
  if (!r) return null;
  const parsed = parseIptuRule(r.parameters);
  if (!parsed.ok) return null;
  return {
    id: r.id,
    fiscalYear: r.fiscalYear,
    version: r.version,
    rule: parsed.data,
    updatedAt: r.createdAt,
  };
}
