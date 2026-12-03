import { notFound, permanentRedirect } from "next/navigation";
import { prisma } from "@g360/database";
import { reportUrl } from "@/lib/reports";

/** Endereço antigo (/meu-bairro/problemas/[id]): redireciona para a página da ocorrência. */
export default async function LegacyReportPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ enviado?: string }>;
}) {
  const { id } = await params;
  const r = await prisma.citizenReport.findUnique({
    where: { id },
    select: { id: true, protocol: true },
  });
  if (!r) notFound();
  const sent = (await searchParams).enviado === "1";
  permanentRedirect(`${reportUrl(r)}${sent ? "?enviado=1" : ""}`);
}
