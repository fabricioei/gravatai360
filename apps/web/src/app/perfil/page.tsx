import type { Metadata } from "next";
import Link from "next/link";
import { KeyRound, LayoutDashboard } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle } from "@g360/ui";
import { ROLE_LABELS, hasPermission, isRole } from "@g360/shared";
import { PageHeader } from "@/components/page-header";
import { SignOutButton } from "@/components/mfa-setup";
import { requireUser } from "@/lib/authz";

export const metadata: Metadata = { title: "Meu perfil", robots: { index: false } };

export default async function ProfilePage() {
  const viewer = await requireUser("/perfil");
  return (
    <>
      <PageHeader
        eyebrow="Perfil"
        title={`Olá, ${viewer.user.name.split(" ")[0]}`}
        description="Gerencie sua conta, preferências e privacidade."
      />
      <div className="container-page grid gap-4 py-8 md:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle>Conta</CardTitle>
            <CardDescription>{viewer.user.email}</CardDescription>
          </CardHeader>
          <CardContent className="space-y-4">
            <div className="flex flex-wrap gap-2">
              {viewer.roles.map((r) => (
                <Badge key={r} tone="accent">
                  {isRole(r) ? ROLE_LABELS[r] : r}
                </Badge>
              ))}
            </div>
            <div className="flex flex-wrap gap-2">
              <Button asChild variant="outline">
                <Link href="/perfil/seguranca">
                  <KeyRound /> Segurança
                </Link>
              </Button>
              {hasPermission(viewer.roles, "admin.access") && (
                <Button asChild variant="outline">
                  <Link href="/admin">
                    <LayoutDashboard /> Painel administrativo
                  </Link>
                </Button>
              )}
              <SignOutButton />
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle>Acompanhamentos e notificações</CardTitle>
            <CardDescription>
              Representantes, projetos, bairros e ideias que você acompanha.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <p className="text-sm text-muted-foreground">
              Disponível na Fase 2 (acompanhar representantes) e Fase 5 (notificações). Exportação e
              exclusão de dados da conta estarão disponíveis antes do lançamento público.
            </p>
          </CardContent>
        </Card>
      </div>
    </>
  );
}
