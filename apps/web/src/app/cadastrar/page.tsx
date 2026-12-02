import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { Card, CardContent } from "@g360/ui";
import { SignUpForm } from "@/components/auth-forms";
import { getSession } from "@/lib/authz";

export const metadata: Metadata = { title: "Criar conta", robots: { index: false } };

export default async function SignUpPage() {
  if (await getSession()) redirect("/perfil");
  return (
    <div className="container-page grid min-h-[70dvh] place-items-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Criar conta</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Coletamos o mínimo necessário: nome de exibição, e-mail e senha. Nunca perguntamos em
              quem você votou.
            </p>
          </div>
          <SignUpForm />
        </CardContent>
      </Card>
    </div>
  );
}
