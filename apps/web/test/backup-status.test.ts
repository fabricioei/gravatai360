import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
const { getBackupStatus, isBackupStale, parseBackupStatus } = await import(
  "../src/lib/backup-status"
);

// Mesmo formato que infra/backup/lib.sh (write_status) grava.
const ok = {
  result: "ok",
  at: "2026-12-03T06:00:05Z",
  files: [{ name: "gravatai360-20261203T060000Z.dump.enc", bytes: 1234 }],
  offsite: true,
  verified: false,
  retentionDays: 14,
};

afterEach(() => {
  delete process.env.BACKUP_STATUS_FILE;
});

describe("situação do backup", () => {
  it("aceita o formato do script e recusa lixo", () => {
    expect(parseBackupStatus(JSON.stringify(ok))?.result).toBe("ok");
    expect(parseBackupStatus("não é json")).toBeNull();
    expect(parseBackupStatus(JSON.stringify({ ...ok, result: "talvez" }))).toBeNull();
  });

  it("atrasado sem sucesso nas últimas 26 horas", () => {
    const s = parseBackupStatus(JSON.stringify(ok));
    expect(isBackupStale(s, new Date("2026-12-04T07:00:00Z"))).toBe(false);
    expect(isBackupStale(s, new Date("2026-12-04T09:00:00Z"))).toBe(true);
    expect(isBackupStale(null)).toBe(true);
  });

  it("lê a última execução e o último sucesso separados", async () => {
    expect(await getBackupStatus()).toEqual({ configured: false, last: null, lastOk: null });
    const dir = mkdtempSync(join(tmpdir(), "g360-backup-"));
    writeFileSync(join(dir, "status.json"), JSON.stringify({ ...ok, result: "fail" }));
    writeFileSync(join(dir, "last-ok.json"), JSON.stringify(ok));
    process.env.BACKUP_STATUS_FILE = join(dir, "status.json");
    const r = await getBackupStatus();
    expect(r.last?.result).toBe("fail");
    expect(r.lastOk?.result).toBe("ok");
  });
});
