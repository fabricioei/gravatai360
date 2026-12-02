import { describe, expect, it } from "vitest";
import { canonicalJson, contentHash, dedupeKey } from "../src/hash";
import { slugify } from "../src/format";

describe("integridade", () => {
  it("hash independe da ordem das chaves", () => {
    expect(contentHash({ a: 1, b: [1, 2] })).toBe(contentHash({ b: [1, 2], a: 1 }));
    expect(canonicalJson({ b: 1, a: undefined })).toBe('{"b":1}');
  });
  it("hash muda quando o conteúdo muda", () => {
    expect(contentHash({ a: 1 })).not.toBe(contentHash({ a: 2 }));
  });
  it("chave de deduplicação normalizada", () => {
    expect(dedupeKey("PNCP", "ABC-1")).toBe("pncp:abc-1");
  });
  it("slug sem acentos", () => {
    expect(slugify("São João — Gravataí")).toBe("sao-joao-gravatai");
  });
});
