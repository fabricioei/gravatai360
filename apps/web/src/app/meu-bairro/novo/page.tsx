import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { ReportForm } from "@/components/report-form";
import { toAgencyInfo } from "@/components/report-route";
import { requireUser } from "@/lib/authz";
import { listCategories, listNeighborhoods } from "@/lib/reports";

export const metadata: Metadata = { title: "Registrar um problema", robots: { index: false } };

export default async function NewReportPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { bairro } = await searchParams;
  await requireUser(
    bairro && /^[a-z0-9-]{2,80}$/.test(bairro)
      ? `/meu-bairro/novo?bairro=${bairro}`
      : "/meu-bairro/novo",
  );
  const [categories, neighborhoods] = await Promise.all([
    listCategories({ activeOnly: true }),
    listNeighborhoods(),
  ]);
  return (
    <div className="container-page pb-32 pt-6 sm:pb-16 sm:pt-10">
      <div className="mx-auto max-w-2xl">
        <Link
          href="/meu-bairro"
          className="inline-flex min-h-11 items-center gap-1.5 text-sm font-medium text-muted-foreground hover:text-foreground"
        >
          <ArrowLeft className="size-4" aria-hidden="true" />
          Meu Bairro, Minha Voz
        </Link>
        <h1 className="mt-3 text-[2rem] font-semibold leading-[1.05] tracking-[-0.04em] sm:text-5xl">
          Registrar um problema
        </h1>
        <p className="mt-3 text-lg text-muted-foreground">
          Três passos: o que é, onde fica e enviar. A equipe encaminha a quem resolve. Em
          emergência, ligue para a Defesa Civil (199) ou os Bombeiros (193).
        </p>
      </div>
      <div className="mt-8">
        <ReportForm
          categories={categories.map((c) => ({
            slug: c.slug,
            name: c.name,
            icon: c.icon,
            color: c.color,
            agency: toAgencyInfo(c.agency),
          }))}
          neighborhoods={neighborhoods.map((n) => ({ id: n.id, name: n.name }))}
          initialNeighborhoodId={neighborhoods.find((n) => n.slug === bairro)?.id ?? ""}
        />
      </div>
    </div>
  );
}
