/**
 * Motor do simulador de IPTU. Não traz nenhum valor de Gravataí embutido: os parâmetros (planta
 * genérica de valores, alíquotas, descontos) vêm de uma regra importada com base legal e publicada
 * após revisão humana. Toda a aritmética é em centavos (bigint), sem ponto flutuante.
 *
 * Modelo de cálculo (o usual na legislação municipal; cada regra declara o seu na base legal):
 *   valor venal do terreno   = área do terreno × valor do m² da zona × fatores do terreno
 *   valor venal da construção = área construída × valor do m² do padrão × fatores da construção
 *   valor venal               = terreno + construção
 *   imposto                   = valor venal × alíquota do uso (faixa inteira ou progressiva por faixas)
 *   final                     = max(imposto, mínimo) − desconto de pagamento à vista (opcional)
 */
import { z } from "zod";
import { applyRate, parseToCents, type Cents } from "./money";

export const IPTU_FORMAT = "g360.iptu/v1";

const decimal = z
  .string()
  .regex(/^\d+(\.\d{1,8})?$/, 'Use número com ponto decimal, como texto (ex.: "0.0085").');
const money = z
  .string()
  .regex(/^\d+(\.\d{1,2})?$/, 'Use valor em reais com ponto (ex.: "123.45").');
const key = z
  .string()
  .regex(/^[a-z0-9_-]{1,40}$/, "Chave com letras minúsculas, números, _ ou - (até 40).");

const factorGroup = z.object({
  key,
  label: z.string().min(2).max(80),
  applies: z.enum(["land", "building"]),
  options: z
    .array(z.object({ key, label: z.string().min(1).max(80), factor: decimal }))
    .min(1)
    .max(30),
});

const bracket = z.object({ upTo: money.optional(), rate: decimal });

export const USE_LABEL = {
  RESIDENTIAL: "Residencial",
  NON_RESIDENTIAL: "Não residencial",
  VACANT_LAND: "Terreno sem construção",
} as const;
export type IptuUse = keyof typeof USE_LABEL;

export const iptuRuleSchema = z
  .object({
    format: z.literal(IPTU_FORMAT),
    fiscalYear: z.number().int().min(2000).max(2100),
    name: z.string().min(3).max(120),
    legalBasis: z.string().min(3).max(300),
    legalBasisUrl: z.url().refine((u) => u.startsWith("https://"), "Use endereço https."),
    effectiveFrom: z.iso.date(),
    zones: z
      .array(z.object({ key, label: z.string().min(1).max(80), landValuePerM2: money }))
      .min(1)
      .max(500),
    buildingStandards: z
      .array(z.object({ key, label: z.string().min(1).max(80), valuePerM2: money }))
      .min(1)
      .max(100),
    factors: z.array(factorGroup).max(10).default([]),
    rateMode: z.enum(["whole", "marginal"]),
    rates: z.object({
      RESIDENTIAL: z.array(bracket).min(1).max(20),
      NON_RESIDENTIAL: z.array(bracket).min(1).max(20),
      VACANT_LAND: z.array(bracket).min(1).max(20),
    }),
    minimumTax: money.optional(),
    singlePaymentDiscount: decimal.optional(),
    notes: z.array(z.string().max(500)).max(20).default([]),
  })
  .strict()
  .superRefine((r, ctx) => {
    for (const [use, list] of Object.entries(r.rates)) {
      list.forEach((b, i) => {
        const last = i === list.length - 1;
        if (!last && !b.upTo) {
          ctx.addIssue({
            code: "custom",
            path: ["rates", use, i, "upTo"],
            message: "Só a última faixa pode ficar sem limite.",
          });
        }
        if (
          i > 0 &&
          b.upTo &&
          list[i - 1]!.upTo &&
          parseToCents(b.upTo) <= parseToCents(list[i - 1]!.upTo!)
        ) {
          ctx.addIssue({
            code: "custom",
            path: ["rates", use, i, "upTo"],
            message: "Os limites das faixas precisam ser crescentes.",
          });
        }
      });
    }
    if (r.singlePaymentDiscount && Number(r.singlePaymentDiscount) >= 1) {
      ctx.addIssue({
        code: "custom",
        path: ["singlePaymentDiscount"],
        message: "Desconto deve ser menor que 1 (ex.: 0.10 = 10%).",
      });
    }
    const dup = (arr: { key: string }[], path: string) => {
      const seen = new Set<string>();
      for (const x of arr) {
        if (seen.has(x.key))
          ctx.addIssue({ code: "custom", path: [path], message: `Chave repetida: ${x.key}` });
        seen.add(x.key);
      }
    };
    dup(r.zones, "zones");
    dup(r.buildingStandards, "buildingStandards");
    dup(r.factors, "factors");
  });

export type IptuRule = z.infer<typeof iptuRuleSchema>;

export function parseIptuRule(
  input: unknown,
): { ok: true; data: IptuRule } | { ok: false; issues: { path: string; message: string }[] } {
  const r = iptuRuleSchema.safeParse(input);
  if (r.success) return { ok: true, data: r.data };
  return {
    ok: false,
    issues: r.error.issues.map((i) => ({ path: i.path.join("."), message: i.message })),
  };
}

export interface IptuInput {
  use: IptuUse;
  zone: string;
  landArea: string; // m², até 2 casas
  builtArea?: string; // m²; ignorado em terreno sem construção
  standard?: string;
  factors?: Record<string, string>; // grupo -> opção
  previousTax?: string; // imposto do ano anterior, para comparação (opcional)
  singlePayment?: boolean;
}

export interface IptuStep {
  label: string;
  formula: string;
  value: Cents;
}

export interface IptuResult {
  steps: IptuStep[];
  venal: Cents;
  rateDescription: string;
  gross: Cents;
  final: Cents;
  previous: Cents | null;
  difference: Cents | null;
  warnings: string[];
}

const AREA = /^\d{1,7}(\.\d{1,2})?$/;

/** área (m², 2 casas) × valor do m² (centavos) — resultado em centavos, arredondado. */
function areaTimes(area: string, perM2: Cents): Cents {
  return applyRate(perM2, area);
}

function fmt(c: Cents) {
  const neg = c < 0n;
  const abs = neg ? -c : c;
  const s = `${abs / 100n}`.replace(/\B(?=(\d{3})+(?!\d))/g, ".");
  return `${neg ? "-" : ""}R$ ${s},${(abs % 100n).toString().padStart(2, "0")}`;
}
function pctLabel(rate: string) {
  return `${(Number(rate) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 4 })}%`;
}

export class IptuInputError extends Error {}

export function simulateIptu(rule: IptuRule, input: IptuInput): IptuResult {
  const warnings: string[] = [];
  const zone = rule.zones.find((z) => z.key === input.zone);
  if (!zone) throw new IptuInputError("Escolha a zona do imóvel.");
  if (!AREA.test(input.landArea))
    throw new IptuInputError("Área do terreno inválida (use até 2 casas decimais).");
  const steps: IptuStep[] = [];

  const chosen = (applies: "land" | "building") =>
    rule.factors
      .filter((g) => g.applies === applies)
      .map((g) => {
        const opt = g.options.find((o) => o.key === input.factors?.[g.key]) ?? g.options[0]!;
        if (!input.factors?.[g.key])
          warnings.push(`"${g.label}" não informado: usado "${opt.label}".`);
        return { group: g, opt };
      });

  let land = areaTimes(input.landArea, parseToCents(zone.landValuePerM2));
  let landFormula = `${input.landArea} m² × ${fmt(parseToCents(zone.landValuePerM2))}/m² (${zone.label})`;
  for (const { group, opt } of chosen("land")) {
    land = applyRate(land, opt.factor);
    landFormula += ` × ${opt.factor} (${group.label}: ${opt.label})`;
  }
  steps.push({ label: "Valor venal do terreno", formula: landFormula, value: land });

  let building = 0n;
  if (input.use !== "VACANT_LAND") {
    const std = rule.buildingStandards.find((s) => s.key === input.standard);
    if (!std) throw new IptuInputError("Escolha o padrão da construção.");
    if (!input.builtArea || !AREA.test(input.builtArea))
      throw new IptuInputError("Área construída inválida.");
    building = areaTimes(input.builtArea, parseToCents(std.valuePerM2));
    let f = `${input.builtArea} m² × ${fmt(parseToCents(std.valuePerM2))}/m² (${std.label})`;
    for (const { group, opt } of chosen("building")) {
      building = applyRate(building, opt.factor);
      f += ` × ${opt.factor} (${group.label}: ${opt.label})`;
    }
    steps.push({ label: "Valor venal da construção", formula: f, value: building });
  }
  const venal = land + building;
  steps.push({ label: "Valor venal do imóvel", formula: "terreno + construção", value: venal });

  const brackets = rule.rates[input.use];
  let gross = 0n;
  let rateDescription: string;
  if (rule.rateMode === "whole") {
    const b = brackets.find((x) => !x.upTo || venal <= parseToCents(x.upTo)) ?? brackets.at(-1)!;
    gross = applyRate(venal, b.rate);
    rateDescription = `${pctLabel(b.rate)} sobre todo o valor venal (${USE_LABEL[input.use]}${b.upTo ? `, faixa até ${fmt(parseToCents(b.upTo))}` : ""})`;
    steps.push({
      label: "Imposto calculado",
      formula: `${fmt(venal)} × ${pctLabel(b.rate)}`,
      value: gross,
    });
  } else {
    let floor = 0n;
    const parts: string[] = [];
    for (const b of brackets) {
      const ceil = b.upTo ? parseToCents(b.upTo) : null;
      const top = ceil === null || venal < ceil ? venal : ceil;
      if (top > floor) {
        const part = applyRate(top - floor, b.rate);
        gross += part;
        parts.push(`${fmt(top - floor)} × ${pctLabel(b.rate)}`);
      }
      if (ceil === null || venal <= ceil) break;
      floor = ceil;
    }
    rateDescription = `progressiva por faixas (${USE_LABEL[input.use]})`;
    steps.push({ label: "Imposto calculado", formula: parts.join(" + "), value: gross });
  }

  let final = gross;
  if (rule.minimumTax && final < parseToCents(rule.minimumTax)) {
    final = parseToCents(rule.minimumTax);
    steps.push({
      label: "Imposto mínimo aplicado",
      formula: `mínimo de ${fmt(final)}`,
      value: final,
    });
  }
  if (input.singlePayment && rule.singlePaymentDiscount) {
    const discount = applyRate(final, rule.singlePaymentDiscount);
    final -= discount;
    steps.push({
      label: "Desconto para pagamento à vista",
      formula: `− ${pctLabel(rule.singlePaymentDiscount)}`,
      value: final,
    });
  }

  let previous: Cents | null = null;
  if (input.previousTax) {
    try {
      previous = parseToCents(input.previousTax);
    } catch {
      warnings.push("Valor do ano anterior ignorado: formato inválido.");
    }
  }
  return {
    steps,
    venal,
    rateDescription,
    gross,
    final,
    previous,
    difference: previous === null ? null : final - previous,
    warnings,
  };
}
