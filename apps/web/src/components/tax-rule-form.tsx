"use client";
import { useActionState, useState } from "react";
import { Button } from "@g360/ui";
import type { TaxRuleImportState } from "@/app/admin/impostos-actions";

export function TaxRuleForm({
  action,
}: {
  action: (prev: TaxRuleImportState, fd: FormData) => Promise<TaxRuleImportState>;
}) {
  const [state, formAction, pending] = useActionState(action, { ok: false });
  const [payload, setPayload] = useState("");
  return (
    <form action={formAction} className="space-y-3">
      <div className="space-y-1">
        <label htmlFor="arquivo" className="text-sm font-medium">
          Arquivo JSON da regra (formato g360.iptu/v1)
        </label>
        <input
          id="arquivo"
          type="file"
          accept="application/json,.json"
          className="block text-sm"
          onChange={async (e) => setPayload((await e.target.files?.[0]?.text()) ?? "")}
        />
      </div>
      <input type="hidden" name="payload" value={payload} />
      <Button type="submit" disabled={!payload || pending}>
        {pending ? "Validando…" : "Validar e cadastrar"}
      </Button>
      {state.message && (
        <div role="status" className={state.ok ? "text-success" : "text-danger"}>
          <p className="font-medium">{state.message}</p>
          {state.issues && (
            <ul className="mt-1 list-disc pl-5 text-sm">
              {state.issues.map((i, n) => (
                <li key={n}>
                  <code>{i.path || "(raiz)"}</code>: {i.message}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </form>
  );
}
