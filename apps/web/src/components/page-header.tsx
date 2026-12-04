import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { CityPicture, PhotoCredit } from "@/components/city-photo";
import { CITY_PHOTOS } from "@/lib/city-photos";

type PhotoName = keyof typeof CITY_PHOTOS;

/** Foto de fundo de cada assunto (pelo selo da página). Páginas de conta e regras ficam sem foto. */
const PHOTO_BY_TOPIC: Record<string, PhotoName> = {
  Política: "camara",
  Transparência: "ponte",
  "Dinheiro público": "ponte",
  Licitações: "ponte",
  Licitação: "ponte",
  Contrato: "ponte",
  Fornecedor: "ponte",
  Participação: "praca",
  "Consulta pública": "praca",
  Ideia: "praca",
  "Minha Voz": "praca",
  Notícias: "praca",
  Busca: "praca",
  Impostos: "itacolomi",
  "IPTU 2027": "itacolomi",
  Cidade: "itacolomi",
  Sobre: "itacolomi",
  Metodologia: "itacolomi",
  "Inteligência artificial": "itacolomi",
  "Transparência do projeto": "itacolomi",
};

/** Enquadramento de cada foto numa faixa larga e baixa. */
const FOCUS: Record<PhotoName, string> = {
  itacolomi: "object-[62%_55%]",
  camara: "object-[50%_30%]",
  ponte: "object-[50%_55%]",
  praca: "object-[50%_50%]",
};

/**
 * Cabeçalho das páginas públicas no mesmo acabamento da inicial: faixa escura de ponta a ponta, com
 * foto da cidade ao fundo (quando o assunto tem uma), selo, título grande em branco e descrição.
 * Ações e selos (children) ficam logo abaixo, sobre o branco, para manter o contraste dos botões.
 */
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
  photo,
  titleAccent,
  actions,
  back,
}: {
  eyebrow?: string;
  title: string;
  description?: ReactNode;
  children?: ReactNode;
  /** Foto de fundo; por padrão escolhida pelo selo. `null` deixa a faixa sem foto. */
  photo?: PhotoName | null;
  /** Fim do título em destaque (verde-água), como na inicial. */
  titleAccent?: string;
  /** Botões dentro da faixa: use `HeaderButton` para o contraste certo sobre o escuro. */
  actions?: ReactNode;
  /** Link de volta, acima do selo. */
  back?: { href: string; label: string };
}) {
  const topic = eyebrow?.split(" · ")[0]?.trim() ?? "";
  const name = photo === undefined ? PHOTO_BY_TOPIC[topic] : (photo ?? undefined);
  const p = name ? CITY_PHOTOS[name] : null;
  return (
    <>
      <section
        className={`relative isolate flex items-end overflow-hidden bg-[#0b192c] text-white ${p ? "min-h-[20rem] sm:min-h-[24rem] lg:min-h-[26rem]" : ""}`}
      >
        {p && name && (
          <>
            <CityPicture
              photo={p}
              alt=""
              priority
              sizes="100vw"
              portraitSizes="100vw"
              className={`absolute inset-0 -z-20 size-full object-cover ${FOCUS[name]}`}
            />
            {/* Véu escuro: garante o contraste do texto sobre qualquer parte da foto. */}
            <div
              aria-hidden="true"
              className="absolute inset-0 -z-10 bg-[linear-gradient(to_top,rgb(5_12_22/0.94)_0%,rgb(5_12_22/0.78)_45%,rgb(5_12_22/0.45)_100%)] sm:bg-[linear-gradient(to_top,rgb(5_12_22/0.9)_0%,rgb(5_12_22/0.55)_55%,rgb(5_12_22/0.25)_100%),linear-gradient(to_right,rgb(5_12_22/0.7)_0%,rgb(5_12_22/0)_70%)]"
            />
          </>
        )}
        <div className="container-page relative w-full pb-10 pt-12 sm:pb-14 sm:pt-20">
          {back && (
            <Link
              href={back.href}
              className="mb-4 inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-white/85 hover:text-white"
            >
              <ArrowLeft className="size-4" aria-hidden="true" />
              {back.label}
            </Link>
          )}
          {eyebrow && (
            <p className="flex w-fit items-center items-center gap-2 rounded-full border border-white/30 px-3.5 py-1.5 text-[0.8125rem] font-medium text-white">
              <span className="size-1.5 rounded-full bg-[#7fe3d6]" aria-hidden="true" />
              {eyebrow}
            </p>
          )}
          <h1
            data-reveal
            className={`max-w-[22ch] text-balance text-[2.375rem] font-semibold leading-[1.02] tracking-[-0.045em] sm:text-5xl lg:text-[3.75rem] ${eyebrow ? "mt-5" : ""}`}
          >
            {title}
            {titleAccent && (
              <>
                {" "}
                <span className="text-[#7fe3d6]">{titleAccent}</span>
              </>
            )}
          </h1>
          {description && (
            <div className="mt-4 max-w-[54ch] text-pretty text-[1.0625rem] leading-relaxed text-white/85 sm:text-xl">
              {description}
            </div>
          )}
          {actions && (
            <div className="mt-8 flex flex-col items-stretch gap-2.5 sm:flex-row sm:flex-wrap sm:items-center">
              {actions}
            </div>
          )}
          {p && (
            <p className="mt-8 text-xs text-white/80 sm:absolute sm:bottom-4 sm:right-6 sm:mt-0 sm:max-w-[40ch] sm:text-right">
              {p.caption} <PhotoCredit photo={p} className="text-white/80" />
            </p>
          )}
        </div>
      </section>
      {children && <div className="container-page">{children}</div>}
    </>
  );
}

/** Classes dos botões sobre a faixa escura: branco sólido (principal) ou contorno claro. */
export const headerButton = {
  solid:
    "press inline-flex h-12 items-center justify-center gap-2 rounded-full bg-white px-6 font-medium text-[#0b192c] transition-colors hover:bg-white/90",
  outline:
    "press inline-flex h-12 items-center justify-center gap-2 rounded-full border border-white/40 px-6 font-medium text-white transition-colors hover:bg-white/10",
} as const;
