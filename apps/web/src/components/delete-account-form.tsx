"use client";
import { useActionState } from "react";
import { Button, Input, Label } from "@g360/ui";
import { DELETE_ACCOUNT_CONFIRMATION } from "@g360/shared";
import { deleteAccount, type DeleteAccountState } from "@/app/perfil/dados/actions";

/** Exclusão da conta. Funciona sem JavaScript; pede a senha (ou login recente) e a palavra de confirmação. */
export function DeleteAccountForm({ hasPassword }: { hasPassword: boolean }) {
  const [state, action, pending] = useActionState<DeleteAccountState, FormData>(deleteAccount, {
    ok: false,
  });
  return (
    <form action={action} className="space-y-4">
      {hasPassword ? (
        <div className="space-y-1.5">
          <Label htmlFor="senha">Sua senha</Label>
          <Input
            id="senha"
            name="senha"
            type="password"
            autoComplete="current-password"
            required
            maxLength={128}
          />
        </div>
      ) : (
        <p className="text-sm text-muted-foreground">
          Você entra com Google ou Apple. Se entrou há mais de 15 minutos, saia e entre de novo
          antes de excluir.
        </p>
      )}
      <div className="space-y-1.5">
        <Label htmlFor="confirmacao">
          Para confirmar, digite <strong>{DELETE_ACCOUNT_CONFIRMATION}</strong>
        </Label>
        <Input
          id="confirmacao"
          name="confirmacao"
          required
          autoComplete="off"
          autoCapitalize="characters"
          spellCheck={false}
          maxLength={20}
        />
      </div>
      {state.message && (
        <p role="alert" className="text-sm text-danger">
          {state.message}
        </p>
      )}
      <Button type="submit" variant="danger" disabled={pending}>
        {pending ? "Excluindo…" : "Excluir minha conta"}
      </Button>
    </form>
  );
}
