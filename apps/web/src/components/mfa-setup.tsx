"use client";
import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { Loader2, ShieldCheck } from "lucide-react";
import { Badge, Button, Input, Label } from "@g360/ui";
import { authClient } from "@/lib/auth-client";
import { safeReturnTo } from "@/lib/safe-return";

/** Ativação de MFA por TOTP: senha → QR code → confirmação com código → códigos de recuperação. */
export function MfaSetup({ enabled, returnTo }: { enabled: boolean; returnTo?: string }) {
  const router = useRouter();
  const [step, setStep] = useState<"idle" | "scan" | "done">(enabled ? "done" : "idle");
  const [qr, setQr] = useState<string | null>(null);
  const [secret, setSecret] = useState<string | null>(null);
  const [backup, setBackup] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [pending, start] = useTransition();

  function begin(fd: FormData) {
    setError(null);
    const password = String(fd.get("password") ?? "");
    start(async () => {
      const { data, error } = await authClient.twoFactor.enable({ password });
      if (error || !data || !("totpURI" in data))
        return setError("Senha incorreta ou não foi possível iniciar a configuração.");
      setQr(await QRCode.toDataURL(data.totpURI, { margin: 1, width: 220 }));
      setSecret(new URL(data.totpURI).searchParams.get("secret"));
      setBackup(data.backupCodes);
      setStep("scan");
    });
  }
  function confirm(fd: FormData) {
    setError(null);
    const code = String(fd.get("code") ?? "").replace(/\s/g, "");
    start(async () => {
      const { error } = await authClient.twoFactor.verifyTotp({ code });
      if (error)
        return setError("Código inválido. Confira o horário do celular e tente novamente.");
      setStep("done");
      router.refresh();
    });
  }

  if (step === "done") {
    return (
      <div className="space-y-4">
        <p className="flex items-center gap-2 font-medium text-success">
          <ShieldCheck className="size-5" aria-hidden="true" /> Verificação em duas etapas ativa
        </p>
        {backup.length > 0 && (
          <div className="rounded-xl border border-warning/30 bg-warning/10 p-4">
            <p className="font-medium">Guarde seus códigos de recuperação em local seguro:</p>
            <ul className="mt-2 grid grid-cols-2 gap-1 font-mono text-sm">
              {backup.map((c) => (
                <li key={c}>{c}</li>
              ))}
            </ul>
          </div>
        )}
        {returnTo && (
          <Button onClick={() => router.push(safeReturnTo(returnTo, "/admin"))}>Continuar</Button>
        )}
      </div>
    );
  }

  return (
    <div className="space-y-4">
      {error && (
        <p
          role="alert"
          className="rounded-xl border border-danger/30 bg-danger/10 p-3 text-sm text-danger"
        >
          {error}
        </p>
      )}
      {step === "idle" && (
        <form action={begin} className="space-y-3">
          <Badge tone="warning">Desativada</Badge>
          <div className="grid gap-1.5">
            <Label htmlFor="mfa-password">Confirme sua senha para ativar</Label>
            <Input
              id="mfa-password"
              name="password"
              type="password"
              autoComplete="current-password"
              required
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Ativar verificação
            em duas etapas
          </Button>
        </form>
      )}
      {step === "scan" && (
        <form action={confirm} className="space-y-4">
          <p className="text-sm text-muted-foreground">
            Escaneie o QR code com um aplicativo autenticador (por exemplo, Google Authenticator,
            Microsoft Authenticator ou 1Password) e digite o código gerado.
          </p>
          {qr && (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={qr}
              alt="QR code para configurar o aplicativo autenticador"
              width={220}
              height={220}
              className="rounded-xl border border-border bg-white p-2"
            />
          )}
          {secret && (
            <p className="text-sm">
              Ou digite a chave manualmente:{" "}
              <code className="break-all rounded bg-muted px-1.5 py-0.5 font-mono">{secret}</code>
            </p>
          )}
          <div className="grid max-w-xs gap-1.5">
            <Label htmlFor="mfa-code">Código de 6 dígitos</Label>
            <Input
              id="mfa-code"
              name="code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              required
            />
          </div>
          <Button type="submit" disabled={pending}>
            {pending && <Loader2 className="animate-spin" aria-hidden="true" />} Confirmar
          </Button>
        </form>
      )}
    </div>
  );
}

export function SignOutButton() {
  const router = useRouter();
  const [pending, start] = useTransition();
  return (
    <Button
      variant="outline"
      disabled={pending}
      onClick={() =>
        start(async () => {
          await authClient.signOut();
          router.push("/");
          router.refresh();
        })
      }
    >
      Sair
    </Button>
  );
}
