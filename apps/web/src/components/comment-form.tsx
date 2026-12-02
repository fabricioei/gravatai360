"use client";
import { useActionState } from "react";
import { Button, Label } from "@g360/ui";
import { createReportComment, type CommentFormState } from "@/app/participacao/report-actions";

export function ReportCommentForm({ reportId }: { reportId: string }) {
  const [state, action, pending] = useActionState<CommentFormState, FormData>(createReportComment, {
    ok: false,
  });
  return (
    <form action={action} className="space-y-2">
      <input type="hidden" name="reportId" value={reportId} />
      <Label htmlFor="comentario">Seu comentário</Label>
      <textarea
        id="comentario"
        name="body"
        rows={3}
        required
        maxLength={1000}
        className="w-full rounded-xl border border-border bg-surface p-3 text-base focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
      />
      {state.message && (
        <p
          role={state.ok ? "status" : "alert"}
          className={state.ok ? "text-sm text-success" : "text-sm text-danger"}
        >
          {state.message}
        </p>
      )}
      <Button type="submit" size="sm" disabled={pending}>
        Comentar
      </Button>
    </form>
  );
}
