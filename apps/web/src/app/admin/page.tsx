import { prisma } from "@g360/database";
import { Card, CardContent } from "@g360/ui";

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
      <h1 className="text-2xl font-semibold tracking-tight">Visão geral</h1>
      <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {stats.map((s) => (
          <li key={s.label}>
            <Card>
              <CardContent className="p-5">
                <p className="text-sm text-muted-foreground">{s.label}</p>
                <p className="mt-1 text-3xl font-semibold tabular-nums">{s.value}</p>
              </CardContent>
            </Card>
          </li>
        ))}
      </ul>
    </div>
  );
}
