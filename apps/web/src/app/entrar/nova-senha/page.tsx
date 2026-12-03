import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@g360/ui";
import { ResetPasswordForm } from "@/components/auth-forms";

export const metadata: Metadata = { title: "Nova senha", robots: { index: false } };

/** Destino do link do e-mail: o servidor de login devolve ?token=… ou ?error=INVALID_TOKEN. */
export default async function NewPasswordPage({
  searchParams,
}: {
  searchParams: Promise<{ token?: string; error?: string }>;
}) {
  const { token, error } = await searchParams;
  const valid = Boolean(token && !error && /^[A-Za-z0-9_-]{8,128}$/.test(token));
  return (
    <div className="container-page grid min-h-[70dvh] place-items-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <h1 className="text-2xl font-semibold tracking-tight">Criar nova senha</h1>
          {valid ? (
            <ResetPasswordForm token={token!} />
          ) : (
            <p role="alert" className="text-sm">
              Este link venceu ou já foi usado.{" "}
              <Link href="/entrar/esqueci" className="text-accent-strong underline">
                Peça um novo link
              </Link>
              .
            </p>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
