"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { AlertCircle, Loader2 } from "lucide-react";
import { Button, Input, Label } from "@g360/ui";
import { signInSchema, signUpSchema } from "@g360/shared";
import { authClient } from "@/lib/auth-client";
import { safeReturnTo } from "@/lib/safe-return";

function ErrorBox({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p
      role="alert"
      className="flex items-start gap-2 rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
    >
      <AlertCircle className="mt-0.5 size-4 shrink-0" aria-hidden="true" /> {message}
    </p>
  );
}

export function SignInForm({ returnTo, providers }: { returnTo?: string; providers: string[] }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const target = safeReturnTo(returnTo, "/perfil");

  function onSubmit(fd: FormData) {
    setError(null);
    const parsed = signInSchema.safeParse({ email: fd.get("email"), password: fd.get("password") });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
    start(async () => {
      const { data, error } = await authClient.signIn.email({ ...parsed.data });
      if (error)
        return setError(
          error.status === 429
            ? "Muitas tentativas. Aguarde um minuto."
            : "E-mail ou senha incorretos.",
        );
      if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) {
        router.push(`/entrar/verificacao?retorno=${encodeURIComponent(target)}`);
        return;
      }
      router.push(target);
      router.refresh();
    });
  }

  return (
    <form action={onSubmit} className="space-y-4" noValidate>
      <ErrorBox message={error} />
      <div className="grid gap-1.5">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Entrar
      </Button>
      {providers.includes("google") && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => authClient.signIn.social({ provider: "google", callbackURL: target })}
        >
          Entrar com Google
        </Button>
      )}
      {providers.includes("apple") && (
        <Button
          type="button"
          variant="outline"
          size="lg"
          className="w-full"
          onClick={() => authClient.signIn.social({ provider: "apple", callbackURL: target })}
        >
          Entrar com Apple
        </Button>
      )}
      <p className="text-center text-sm text-muted-foreground">
        Ainda não tem conta?{" "}
        <Link
          href="/cadastrar"
          className="font-medium text-accent-strong underline underline-offset-4"
        >
          Cadastre-se
        </Link>
      </p>
    </form>
  );
}

export function SignUpForm() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function onSubmit(fd: FormData) {
    setError(null);
    const parsed = signUpSchema.safeParse({
      name: fd.get("name"),
      email: fd.get("email"),
      password: fd.get("password"),
      acceptTerms: fd.get("acceptTerms") === "on",
    });
    if (!parsed.success) return setError(parsed.error.issues[0]?.message ?? "Dados inválidos.");
    start(async () => {
      const { error } = await authClient.signUp.email({
        name: parsed.data.name,
        email: parsed.data.email,
        password: parsed.data.password,
      });
      if (error) {
        return setError(
          error.status === 422 || error.code === "USER_ALREADY_EXISTS"
            ? "Já existe uma conta com este e-mail."
            : error.status === 429
              ? "Muitas tentativas. Aguarde alguns minutos."
              : "Não foi possível concluir o cadastro.",
        );
      }
      router.push("/perfil");
      router.refresh();
    });
  }

  return (
    <form action={onSubmit} className="space-y-4" noValidate>
      <ErrorBox message={error} />
      <div className="grid gap-1.5">
        <Label htmlFor="name">Nome de exibição</Label>
        <Input id="name" name="name" autoComplete="nickname" required maxLength={60} />
        <p className="text-xs text-muted-foreground">Pode ser um apelido. Não pedimos CPF.</p>
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="email">E-mail</Label>
        <Input id="email" name="email" type="email" autoComplete="email" required />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="password">Senha</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="new-password"
          minLength={10}
          required
        />
        <p className="text-xs text-muted-foreground">Mínimo de 10 caracteres.</p>
      </div>
      <label className="flex items-start gap-3 text-sm">
        <input
          type="checkbox"
          name="acceptTerms"
          className="mt-1 size-5 accent-[var(--accent-strong)]"
          required
        />
        <span>
          Li e aceito os{" "}
          <Link href="/termos" className="text-accent-strong underline">
            termos de uso
          </Link>{" "}
          e a{" "}
          <Link href="/privacidade" className="text-accent-strong underline">
            política de privacidade
          </Link>
          .
        </span>
      </label>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Criar conta
      </Button>
    </form>
  );
}

export function TotpVerifyForm({ returnTo }: { returnTo?: string }) {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();
  function onSubmit(fd: FormData) {
    const code = String(fd.get("code") ?? "").replace(/\s/g, "");
    if (!/^\d{6}$/.test(code))
      return setError("Informe o código de 6 dígitos do aplicativo autenticador.");
    start(async () => {
      const { error } = await authClient.twoFactor.verifyTotp({ code, trustDevice: false });
      if (error) return setError("Código inválido ou expirado.");
      router.push(safeReturnTo(returnTo, "/admin"));
      router.refresh();
    });
  }
  return (
    <form action={onSubmit} className="space-y-4" noValidate>
      <ErrorBox message={error} />
      <div className="grid gap-1.5">
        <Label htmlFor="code">Código de verificação</Label>
        <Input
          id="code"
          name="code"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          required
          className="text-center text-2xl tracking-[0.4em]"
        />
      </div>
      <Button type="submit" size="lg" className="w-full" disabled={pending}>
        {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Verificar
      </Button>
    </form>
  );
}
