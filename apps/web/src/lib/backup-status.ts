import "server-only";
import { readFile } from "node:fs/promises";
import { dirname, join } from "node:path";
import { z } from "zod";

/**
 * Situação do backup escrita pelo serviço "backup" (infra/backup/lib.sh, write_status) num volume
 * montado só para leitura no site. Contém apenas nomes, tamanhos e horários.
 */
const statusSchema = z.object({
  result: z.enum(["ok", "fail"]),
  at: z.iso.datetime(),
  files: z.array(z.object({ name: z.string().max(200), bytes: z.number().int().nonnegative() })),
  offsite: z.boolean(),
  verified: z.boolean(),
  retentionDays: z.number().int().positive().optional(),
});
export type BackupStatus = z.infer<typeof statusSchema>;

export function parseBackupStatus(text: string): BackupStatus | null {
  try {
    const r = statusSchema.safeParse(JSON.parse(text));
    return r.success ? r.data : null;
  } catch {
    return null;
  }
}

async function readStatus(path: string) {
  try {
    return parseBackupStatus(await readFile(path, "utf8"));
  } catch {
    return null;
  }
}

export async function getBackupStatus(): Promise<{
  configured: boolean;
  last: BackupStatus | null;
  lastOk: BackupStatus | null;
}> {
  const path = process.env.BACKUP_STATUS_FILE;
  if (!path) return { configured: false, last: null, lastOk: null };
  const [last, lastOk] = await Promise.all([
    readStatus(path),
    readStatus(join(dirname(path), "last-ok.json")),
  ]);
  return { configured: true, last, lastOk };
}

/** Considera atrasado quando o último sucesso tem mais de 26 horas (backup diário). */
export function isBackupStale(lastOk: BackupStatus | null, now = new Date()) {
  if (!lastOk) return true;
  return now.getTime() - new Date(lastOk.at).getTime() > 26 * 3600 * 1000;
}
