import { describe, expect, it } from "vitest";
import { pivotRreo, rreoToCsv } from "../src/rreo";

const rows = [
  { rotulo: "R", coluna: "C1", cod_conta: "1", conta: "Conta A", valor: 10 },
  { rotulo: "R", coluna: "C2", cod_conta: "1", conta: "Conta A", valor: 20 },
  { rotulo: "R", coluna: "C1", cod_conta: "2", conta: "Conta B; com ponto e vírgula", valor: null },
];

describe("RREO", () => {
  it("organiza conta × coluna sem somar nem renomear", () => {
    const t = pivotRreo(rows);
    expect(t.columns).toEqual(["C1", "C2"]);
    expect(t.rows.map((r) => [r.conta, r.values])).toEqual([
      ["Conta A", [10, 20]],
      ["Conta B; com ponto e vírgula", [null, null]],
    ]);
  });
  it("exporta CSV com escape", () => {
    const csv = rreoToCsv(rows).split("\r\n");
    expect(csv[0]).toBe("rotulo;cod_conta;conta;coluna;valor");
    expect(csv[3]).toBe('R;2;"Conta B; com ponto e vírgula";C1;');
  });
});
