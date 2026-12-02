"use server";
import { redirect } from "next/navigation";
import { z } from "zod";
import { getViewer } from "@/lib/authz";
import { runGravi, type GraviOutcome } from "@/lib/gravi";

export type GraviState = { question?: string; outcome?: GraviOutcome; error?: string };

const schema = z
  .string()
  .trim()
  .min(5, "Escreva uma pergunta com ao menos 5 caracteres.")
  .max(500, "Use no máximo 500 caracteres.");

export async function askGraviAction(_prev: GraviState, fd: FormData): Promise<GraviState> {
  const viewer = await getViewer();
  if (!viewer) redirect("/entrar?retorno=%2Fia");
  const parsed = schema.safeParse(fd.get("pergunta") ?? "");
  if (!parsed.success) return { error: parsed.error.issues[0]!.message };
  const outcome = await runGravi(viewer.user.id, parsed.data);
  return { question: parsed.data, outcome };
}
