import type { Metadata } from "next";
import Link from "next/link";
import { Card, CardContent } from "@g360/ui";
import { ForgotPasswordForm } from "@/components/auth-forms";
import { mailEnabled } from "@/lib/mail";

export const metadata: Metadata = { title: "Esqueci minha senha", robots: { index: false } };

export default function ForgotPasswordPage() {
  return (
    <div className="container-page grid min-h-[70dvh] place-items-center py-10">
      <Card className="w-full max-w-md">
        <CardContent className="space-y-6 p-6 sm:p-8">
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Esqueci minha senha</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Informe o e-mail da conta. Mandamos um link para você criar uma nova senha.
            </p>
          </div>
          {mailEnabled() ? (
            <ForgotPasswordForm />
          ) : (
            <p role="status" className="text-sm">
              O envio de e-mails ainda não está ligado neste servidor. Peça ajuda pelo canal de
              contato em{" "}
              <Link href="/sobre" className="text-accent-strong underline">
                Sobre
              </Link>
              .
            </p>
          )}
          <p className="text-center text-sm">
            <Link href="/entrar" className="text-accent-strong underline underline-offset-4">
              Voltar para entrar
            </Link>
          </p>
        </CardContent>
      </Card>
    </div>
  );
}
