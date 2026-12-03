"use client";
import { useActionState, useState } from "react";
import { Badge, Button } from "@g360/ui";
import { importLegislative, type ImportState } from "@/app/admin/legislativo-actions";

const LABELS: Record<string, string> = {
  parties: "Partidos",
  representatives: "Representantes",
  terms: "Mandatos",
  contacts: "Contatos",
  elections: "Resultados de eleição",
  projects: "Projetos",
  authors: "Autorias",
  documents: "Documentos",
  sessions: "Sessões",
  attendance: "Presenças",
  votes: "Votos",
  laws: "Leis",
  decrees: "Decretos",
};

export function AdminImportForm() {
  const [state, action, pending] = useActionState<ImportState, FormData>(importLegislative, null);
  const [payload, setPayload] = useState("");
  const [fileName, setFileName] = useState("");
  const [simulatedPayload, setSimulatedPayload] = useState<string | null>(null);

  const simulatedOk =
    state?.kind === "result" &&
    state.result.dryRun &&
    state.result.ok &&
    simulatedPayload === payload;
  const applied = state?.kind === "result" && !state.result.dryRun && state.result.ok;

  return (
    <div className="space-y-5">
      <form
        action={(fd) => {
          if (fd.get("mode") === "simulate") setSimulatedPayload(payload);
          return action(fd);
        }}
        className="space-y-4"
      >
        <div>
          <label htmlFor="arquivo" className="mb-1 block text-sm font-medium">
            Arquivo JSON (formato g360.legislativo/v1, até 4 MB)
          </label>
          <input
            id="arquivo"
            type="file"
            accept="application/json,.json"
            className="block w-full text-sm file:mr-3 file:h-11 file:rounded-xl file:border file:border-border file:bg-surface file:px-4 file:text-sm"
            onChange={async (e) => {
              const f = e.target.files?.[0];
              setFileName(f?.name ?? "");
              setPayload(f ? await f.text() : "");
              setSimulatedPayload(null);
            }}
          />
          {fileName && (
            <p className="mt-1 text-xs text-muted-foreground">
              {fileName} · {(new Blob([payload]).size / 1024).toFixed(1)} KB
            </p>
          )}
        </div>
        <input type="hidden" name="payload" value={payload} />
        <div className="flex flex-wrap gap-2">
          <Button
            type="submit"
            name="mode"
            value="simulate"
            variant="outline"
            disabled={!payload || pending}
          >
            {pending ? "Processando…" : "1. Simular"}
          </Button>
          <Button type="submit" name="mode" value="apply" disabled={!simulatedOk || pending}>
            2. Aplicar importação
          </Button>
        </div>
        <p className="text-xs text-muted-foreground">
          A simulação executa tudo e desfaz no final. “Aplicar” só é liberado depois de uma
          simulação sem erros do mesmo arquivo. Nada é publicado automaticamente.
        </p>
      </form>

      <div aria-live="polite">
        {state?.kind === "invalid" && (
          <Issues issues={state.issues} title="O arquivo tem problemas" />
        )}
        {state?.kind === "result" && (
          <div className="space-y-4 rounded-xl border border-border bg-surface p-4">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="font-semibold">
                {state.result.dryRun ? "Resultado da simulação" : "Importação aplicada"}
              </h2>
              {state.result.ok ? (
                <Badge tone="success">{applied ? "Gravado e auditado" : "Sem erros"}</Badge>
              ) : (
                <Badge tone="danger">Com erros: nada foi gravado</Badge>
              )}
            </div>
            <div
              className="overflow-x-auto"
              role="region"
              aria-label="Tabela com rolagem horizontal"
              tabIndex={0}
            >
              <table className="w-full min-w-[420px] text-left text-sm">
                <thead className="text-muted-foreground">
                  <tr>
                    <th scope="col" className="py-1 pr-4 font-medium">
                      Tipo
                    </th>
                    <th scope="col" className="py-1 pr-4 font-medium">
                      Novos
                    </th>
                    <th scope="col" className="py-1 pr-4 font-medium">
                      Alterados
                    </th>
                    <th scope="col" className="py-1 font-medium">
                      Sem mudança
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {Object.entries(state.result.counts)
                    .filter(([, c]) => c.created + c.updated + c.unchanged > 0)
                    .map(([k, c]) => (
                      <tr key={k} className="border-t border-border">
                        <th scope="row" className="py-1 pr-4 font-normal">
                          {LABELS[k] ?? k}
                        </th>
                        <td className="py-1 pr-4">{c.created}</td>
                        <td className="py-1 pr-4">{c.updated}</td>
                        <td className="py-1">{c.unchanged}</td>
                      </tr>
                    ))}
                </tbody>
              </table>
            </div>
            {state.result.backToReview.length > 0 && (
              <div className="text-sm">
                <p className="font-medium">
                  {state.result.dryRun ? "Voltarão" : "Voltaram"} para revisão por terem mudado:
                </p>
                <ul className="list-disc pl-5 text-muted-foreground">
                  {state.result.backToReview.map((b) => (
                    <li key={b.id}>{b.label}</li>
                  ))}
                </ul>
              </div>
            )}
            {state.result.issues.length > 0 && (
              <Issues issues={state.result.issues} title="Referências não resolvidas" />
            )}
            <p className="break-all text-xs text-muted-foreground">
              Hash do arquivo: {state.result.fileHash}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function Issues({ issues, title }: { issues: { path: string; message: string }[]; title: string }) {
  return (
    <div className="rounded-xl border border-danger/40 bg-danger/5 p-4 text-sm">
      <p className="font-semibold text-danger">{title}</p>
      <ul className="mt-2 space-y-1">
        {issues.map((i, n) => (
          <li key={n}>
            {i.path && <code className="mr-1 rounded bg-muted px-1 text-xs">{i.path}</code>}
            {i.message}
          </li>
        ))}
      </ul>
    </div>
  );
}
