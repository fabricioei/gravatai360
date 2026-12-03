import { prisma } from "@g360/database";

export const metadata = { title: "Visão geral" };

function since24h() {
  return new Date(Date.now() - 86400_000);
}

export default async function AdminHome() {
  const dayAgo = since24h();
  const [users, sources, healthy, jobs, runsFailed, corrections, moderation, security] =
    await Promise.all([
      prisma.user.count({ where: { deletedAt: null } }),
      prisma.publicSource.count(),
      prisma.publicSource.count({ where: { health: "HEALTHY" } }),
      prisma.collectionJob.count({ where: { enabled: true } }),
      prisma.collectionRun.count({ where: { status: "FAILED", createdAt: { gte: dayAgo } } }),
      prisma.correctionRequest.count({ where: { status: "PENDING" } }),
      prisma.moderationItem.count({ where: { status: "PENDING" } }),
      prisma.securityEvent.count({ where: { createdAt: { gte: dayAgo } } }),
    ]);
  const stats = [
    { label: "Usuários ativos", value: users },
    { label: "Fontes registradas", value: sources },
    { label: "Fontes operando", value: healthy },
    { label: "Agentes habilitados", value: jobs },
    { label: "Execuções com falha (24h)", value: runsFailed },
    { label: "Correções pendentes", value: corrections },
    { label: "Itens na moderação", value: moderation },
    { label: "Eventos de segurança (24h)", value: security },
  ];
  return (
    <div className="space-y-6">
      <h1 className="page-title">Visão geral</h1>
      <dl className="grid grid-cols-2 gap-x-8 border-t border-foreground/15 xl:grid-cols-4">
        {stats.map((s) => (
          <div key={s.label} className="border-b border-border py-5">
            <dt className="text-sm text-muted-foreground">{s.label}</dt>
            <dd className="stat-value">{s.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
