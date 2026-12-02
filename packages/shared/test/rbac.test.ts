import { describe, expect, it } from "vitest";
import { canGrantRole, hasPermission, requiresMfa } from "../src/rbac";

describe("RBAC", () => {
  it("cidadão só participa", () => {
    expect(hasPermission(["CITIZEN"], "citizen.participate")).toBe(true);
    expect(hasPermission(["CITIZEN"], "admin.access")).toBe(false);
  });
  it("representante responde, mas não publica conteúdo oficial nem acessa o painel", () => {
    expect(hasPermission(["REPRESENTATIVE"], "representative.respond")).toBe(true);
    expect(hasPermission(["REPRESENTATIVE"], "content.publish")).toBe(false);
    expect(hasPermission(["REPRESENTATIVE"], "admin.access")).toBe(false);
  });
  it("moderador modera mas não opera agentes", () => {
    expect(hasPermission(["MODERATOR"], "moderation.review")).toBe(true);
    expect(hasPermission(["MODERATOR"], "agents.operate")).toBe(false);
  });
  it("admin gerencia papéis (dentro da hierarquia), editor não", () => {
    expect(hasPermission(["ADMIN"], "roles.manage")).toBe(true);
    expect(hasPermission(["EDITOR"], "roles.manage")).toBe(false);
  });
  it("superadmin tem todas as permissões", () => {
    expect(hasPermission(["SUPERADMIN"], "roles.manage")).toBe(true);
  });
  it("papéis desconhecidos são ignorados", () => {
    expect(hasPermission(["ROOT"], "admin.access")).toBe(false);
    expect(hasPermission(undefined, "admin.access")).toBe(false);
  });
  it("MFA obrigatório para papéis administrativos", () => {
    expect(requiresMfa(["CITIZEN"])).toBe(false);
    expect(requiresMfa(["CITIZEN", "EDITOR"])).toBe(true);
  });
  it("concessão de papéis respeita hierarquia", () => {
    expect(canGrantRole(["ADMIN"], "EDITOR")).toBe(true);
    expect(canGrantRole(["ADMIN"], "ADMIN")).toBe(false);
    expect(canGrantRole(["SUPERADMIN"], "ADMIN")).toBe(true);
    expect(canGrantRole(["EDITOR"], "CITIZEN")).toBe(false);
  });
});
