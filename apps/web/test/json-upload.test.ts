import { describe, expect, it } from "vitest";
import { parseUploadedJson } from "@/lib/json-upload";

describe("parseUploadedJson", () => {
  it("lê JSON puro", () => {
    expect(parseUploadedJson('{"a":1}')).toEqual({ a: 1 });
    expect(parseUploadedJson("[1,2]")).toEqual([1, 2]);
  });

  it("ignora o cabeçalho do pnpm antes do primeiro {", () => {
    const text =
      '\n> @g360/worker@0.1.0 tse:candidatos /app/apps/worker\n> tsx src/cli/tse-candidatos.ts "/dados/x.csv"\n\n{"representatives":[]}\n';
    expect(parseUploadedJson(text)).toEqual({ representatives: [] });
  });

  it("recusa texto sem JSON válido", () => {
    expect(() => parseUploadedJson("nada aqui")).toThrow(SyntaxError);
    expect(() => parseUploadedJson('cabeçalho {"a":')).toThrow(SyntaxError);
  });
});
