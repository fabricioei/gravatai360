import { describe, expect, it } from "vitest";
import { parsePlantaTabelaXV, plantaArquivo } from "../src/planta";

const sample = `===== PAGINA 29 =====
01 01 999 RUA FORA DA TABELA 1 D CENTRO 1,0000
===== PAGINA 30 =====
ESTE DOCUMENTO FOI ASSINADO DIGITALMENTE EM: 04/12/2026 10:11:52

ANEXO I
Lei Complementar nº 16, de 1º de dezembro de 2026.

TABELA XV
PLANTA GENÉRICA DE VALORES DE TERRENOS – PREÇO DO METRO
QUADRADO DE TERRENO E DE GLEBA
Distrito Setor Cód.Logr. Tipo Nome Logradouro Seção Lado Bairro Valor m²
(UFM)
01 01 121 RUA JÚLIO VERNE 74 D PARQUE RES. SAO
VICENTE
108,2161
01 01 163 RUA ABELARDO BARBOSA
(CENTRO)
50 E CENTRO 172,6232
Rio Grande do Sul, 03 de Dezembro de 2026 • Diário CESPRO de publicações oﬁciais • Nº 155
30
===== PAGINA 31 =====
01 02 7 RUA 7 DE SETEMBRO 12 E VILA PROVINCIA - 2ª FASE 91,6148
01 02 8 RUA SEM VALOR 12 X CENTRO 1,0000
===== PAGINA 503 =====
01 01 1 RUA DEPOIS DA TABELA 1 D CENTRO 1,0000
`;

describe("planta da LC 16/2026", () => {
  const { trechos, recusadas } = parsePlantaTabelaXV(sample);

  it("junta nomes quebrados em várias linhas e ignora cabeçalhos e rodapés", () => {
    expect(
      trechos.map((t) => [t.codigo, t.tipo, t.nome, t.secao, t.lado, t.bairro, t.ufm]),
    ).toEqual([
      ["121", "RUA", "JÚLIO VERNE", 74, "D", "PARQUE RES. SAO VICENTE", "108.2161"],
      ["163", "RUA", "ABELARDO BARBOSA (CENTRO)", 50, "E", "CENTRO", "172.6232"],
      ["7", "RUA", "7 DE SETEMBRO", 12, "E", "VILA PROVINCIA - 2ª FASE", "91.6148"],
    ]);
  });

  it("guarda a linha que não segue o formato, sem inventar", () => {
    expect(recusadas).toEqual(["01 02 8 RUA SEM VALOR 12 X CENTRO 1,0000"]);
  });

  it("monta o arquivo compacto por logradouro", () => {
    const a = plantaArquivo(trechos, "LC 16/2026", "DO 155");
    expect(a.totalTrechos).toBe(3);
    expect(a.bairros).toEqual(["CENTRO", "PARQUE RES. SAO VICENTE", "VILA PROVINCIA - 2ª FASE"]);
    expect(a.logradouros[0]).toEqual(["121", "RUA", "JÚLIO VERNE", [[74, "D", 1, "108.2161"]]]);
  });
});
