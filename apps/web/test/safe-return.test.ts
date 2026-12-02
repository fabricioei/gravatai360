import { describe, expect, it } from "vitest";
import { safeReturnTo } from "@/lib/safe-return";

describe("safeReturnTo (proteção contra open redirect)", () => {
  it("aceita caminhos internos", () => {
    expect(safeReturnTo("/admin/usuarios")).toBe("/admin/usuarios");
  });
  it.each([
    "https://evil.example",
    "//evil.example",
    "/\\evil.example",
    "javascript:alert(1)",
    "",
    null,
    undefined,
  ])("rejeita %s", (v) => {
    expect(safeReturnTo(v as string, "/")).toBe("/");
  });
});
