import { describe, expect, it } from "vitest";
import { parseLegislativeImport } from "@g360/shared";
import {
  camaraSessionsToImport,
  parseCamaraTitle,
  parseCamaraVote,
  type CamaraRawSession,
} from "../src";

// Estrutura conferida na Reunião Ordinária de 24/11/2026 (leitura assistida, 03/12/2026).
const session: CamaraRawSession = {
  url: "/sessao/reuniao-ordinaria-de-24-11-2026-4071",
  date: "2026-11-24",
  kind: "Ordinária",
  pres: [
    ["Airton Leal Vasconcelos", "Presente"],
    ["Marcia Becker", "Presente"],
    ["Paulinho da Farmácia", "Ausência justificada"],
    ["Fábio Ávila", "Ausente"],
  ],
  ap: [
    {
      title: "Mensagem Retificativa 1/2026 do Projeto De Lei Do Executivo 89/2026",
      authors: ["Poder Executivo"],
      em: "MENSAGEM RETIFICATIVA AO PL 89/2026",
      doc: "/documento/mensagem-retificativa-1-2026-do-projeto-de-lei-do-executivo-89-2026-369087",
    },
  ],
  vt: [
    {
      title: "Projeto De Lei 88/2026",
      res: "",
      authors: ["Hiago Pacheco"],
      em: "Institui as Diretrizes Municipais para a promoção da Educação Financeira.",
      doc: "/documento/projeto-de-lei-88-2026-365912",
    },
    {
      title: "Requerimento 1082/2026",
      res: "Aprovado",
      authors: ["Marcia Becker"],
      em: "Sessão Solene de Homenagem às empresas e Entidades Gravataienses",
      doc: "/documento/requerimento-1082-2026-368994",
      votes: [
        ["Tio Airton", "Favorável"],
        ["Marcia Becker", "Favorável"],
        ["Paulinho da Farmácia", "não votou"],
        ["Fulano", "não votou"],
        ["Beltrano", "Voto estranho"],
      ],
    },
  ],
};

describe("sessões da Câmara → importação", () => {
  it("separa tipo, número e ano, e leva o projeto no tipo da emenda", () => {
    expect(parseCamaraTitle("Projeto De Lei Do Executivo 89/2026")).toEqual({
      kind: "Projeto de Lei do Executivo",
      number: 89,
      year: 2026,
    });
    expect(parseCamaraTitle("Emenda Modificativa 1/2026 do Projeto De Lei 88/2026")).toEqual({
      kind: "Emenda Modificativa (Projeto de Lei 88/2026)",
      number: 1,
      year: 2026,
    });
    // Sessão de 03/12/2026: o tipo completo passaria de 60 caracteres; o projeto vai abreviado.
    expect(
      parseCamaraTitle(
        "Pedido de Urgência do Executivo 1/2026 do Projeto De Lei Do Executivo 97/2026",
      ),
    ).toEqual({
      kind: "Pedido de Urgência do Executivo (PL do Executivo 97/2026)",
      number: 1,
      year: 2026,
    });
    expect(parseCamaraTitle("Sem número")).toBeNull();
  });

  it("não presume voto: rótulo desconhecido não vira opção", () => {
    expect(parseCamaraVote("Favorável", false)).toBe("YES");
    expect(parseCamaraVote("Contrário", false)).toBe("NO");
    expect(parseCamaraVote("Contra", false)).toBe("NO"); // como publicado em 26/11/2026
    expect(parseCamaraVote("Não Votou", false)).toBe("UNAVAILABLE");
    expect(parseCamaraVote("Abstenção", false)).toBe("ABSTENTION");
    expect(parseCamaraVote("não votou", true)).toBe("ABSENT");
    expect(parseCamaraVote("não votou", false)).toBe("UNAVAILABLE");
    expect(parseCamaraVote("Voto estranho", false)).toBeNull();
  });

  it("gera arquivo válido com presença, matérias, autores e votos", () => {
    const { data, warnings } = camaraSessionsToImport([session], "2026-12-03");
    const parsed = parseLegislativeImport(data);
    expect(parsed.ok ? [] : parsed.issues).toEqual([]);

    expect(data.sessions).toEqual([
      {
        externalId: "cmg-sessao-4071",
        kind: "Ordinária",
        date: "2026-11-24",
        sourceUrl: "https://www.cmgravatai.rs.gov.br/sessao/reuniao-ordinaria-de-24-11-2026-4071",
        attendance: [
          { representative: "tio-airton", present: true }, // nome completo na Câmara, nome de urna no portal
          { representative: "marcia-becker", present: true },
          {
            representative: "paulinho-da-farmacia",
            present: false,
            justification: "Ausência justificada",
          },
          { representative: "fabio-avila", present: false },
        ],
      },
    ]);

    const byId = new Map(data.projects!.map((p) => [p.externalId, p]));
    // Autor que não é vereador fica só como nome.
    expect(byId.get("cmg-doc-369087")?.authors).toEqual([{ name: "Poder Executivo" }]);
    expect(byId.get("cmg-doc-365912")).toMatchObject({
      kind: "Projeto de Lei",
      number: 88,
      stage: "FILED",
      sourceUrl: "https://www.cmgravatai.rs.gov.br/documento/projeto-de-lei-88-2026-365912",
    });
    expect(byId.get("cmg-doc-368994")).toMatchObject({
      stage: "APPROVED",
      authors: [{ name: "Marcia Becker", representative: "marcia-becker" }],
    });

    expect(data.votes!.map((v) => [v.representative, v.choice, v.result])).toEqual([
      ["tio-airton", "YES", "Aprovado"],
      ["marcia-becker", "YES", "Aprovado"],
      ["paulinho-da-farmacia", "ABSENT", "Aprovado"],
      ["fulano", "UNAVAILABLE", "Aprovado"],
    ]);
    expect(warnings).toEqual([
      'Sessão de 2026-11-24: voto "Voto estranho" de "Beltrano" em Requerimento 1082/2026 não reconhecido; não entrou.',
    ]);
  });

  it("usa o slug do portal para nomes diferentes do TSE e inclui suplente em exercício", () => {
    const s: CamaraRawSession = {
      ...session,
      pres: [
        ["Tedesco", "Presente"],
        ["Sargento Claudecir Lemes", "Presente"],
        ["Cláudio Ávila", "Presente"],
      ],
      ap: [],
      vt: [{ ...session.vt[1]!, authors: ["Tedesco"], votes: [["Beto Bacamarte", "Favorável"]] }],
    };
    const { data } = camaraSessionsToImport([s], "2026-12-03");
    expect(parseLegislativeImport(data).ok).toBe(true);
    expect(data.sessions![0]!.attendance!.map((a) => a.representative)).toEqual([
      "aureo-tedesco-agropecuaria",
      "claudecir-lemes",
      "claudio-avila",
    ]);
    expect(data.projects![0]!.authors).toEqual([
      { name: "Tedesco", representative: "aureo-tedesco-agropecuaria" },
    ]);
    expect(data.representatives!.map((r) => [r.slug, r.fullName])).toEqual([
      ["claudio-avila", "Cláudio Roberto Pereira Ávila"],
      ["beto-bacamarte", "Beto Bacamarte"],
    ]);
  });

  it("matéria que volta em outra sessão não duplica e guarda o resultado", () => {
    const later: CamaraRawSession = {
      ...session,
      url: "/sessao/reuniao-ordinaria-de-26-11-2026-4072",
      date: "2026-11-26",
      ap: [],
      vt: [{ ...session.vt[0]!, res: "Aprovado" }],
    };
    const { data } = camaraSessionsToImport([later, session], "2026-12-03");
    expect(data.sessions!.map((s) => s.date)).toEqual(["2026-11-24", "2026-11-26"]);
    const pl = data.projects!.filter((p) => p.externalId === "cmg-doc-365912");
    expect(pl).toHaveLength(1);
    expect(pl[0]!.stage).toBe("APPROVED");
  });

  it('matéria repetida na sessão: fica o registro com voto, não o "Prejudicado" sem voto', () => {
    // Como na Reunião Ordinária de 17/12/2026: PL do Executivo 102/2026 aparece primeiro como
    // "Prejudicado" (todos "Não Votou") e depois como "Aprovado" com o voto nominal.
    const pl = {
      title: "Projeto De Lei Do Executivo 102/2026",
      authors: ["Poder Executivo"],
      em: "Autoriza o Poder Executivo a contratar operação de crédito.",
      doc: "/documento/projeto-de-lei-do-executivo-102-2026-369950",
    };
    const s: CamaraRawSession = {
      ...session,
      ap: [],
      vt: [
        {
          ...pl,
          res: "Prejudicado",
          votes: [
            ["Tio Airton", "Não Votou"],
            ["Marcia Becker", "Não Votou"],
          ],
        },
        {
          ...pl,
          res: "Aprovado",
          votes: [
            ["Tio Airton", "Favorável"],
            ["Marcia Becker", "Contrário"],
          ],
        },
        { ...pl, res: "Prejudicado", votes: [["Tio Airton", "Não Votou"]] },
      ],
    };
    const { data, warnings } = camaraSessionsToImport([s], "2026-12-18");
    expect(data.votes!.map((v) => [v.representative, v.choice, v.result])).toEqual([
      ["tio-airton", "YES", "Aprovado"],
      ["marcia-becker", "NO", "Aprovado"],
    ]);
    expect(warnings.filter((w) => w.includes("ficou o segundo"))).toHaveLength(2);
    expect(warnings.filter((w) => w.includes("ficou só o primeiro"))).toHaveLength(1);
  });
});
