import { describe, expect, it } from "vitest";
import { strToU8, zipSync } from "fflate";
import { directDownloadUrl, docxTables, docxTablesFromXml } from "../src/docx";

const cell = (t: string) =>
  `<w:tc><w:tcPr/><w:p><w:r><w:t xml:space="preserve">${t}</w:t></w:r></w:p></w:tc>`;
const row = (...c: string[]) => `<w:tr w:rsidR="1">${c.map(cell).join("")}</w:tr>`;
const doc = `<w:document><w:body><w:p><w:r><w:t>Anexo</w:t></w:r></w:p><w:tbl>${row("Logradouro", "Bairro", "UFM/m²")}${row("Rua A &amp; B", "Centro", "91,6148")}</w:tbl><w:tbl>${row("x")}</w:tbl></w:body></w:document>`;

describe("docx", () => {
  it("lê as células de cada tabela", () => {
    const t = docxTablesFromXml(doc);
    expect(t).toHaveLength(2);
    expect(t[0]!.rows).toEqual([
      ["Logradouro", "Bairro", "UFM/m²"],
      ["Rua A & B", "Centro", "91,6148"],
    ]);
  });

  it("abre o zip do .docx", () => {
    const bytes = zipSync({
      "word/document.xml": strToU8(doc),
      "[Content_Types].xml": strToU8("<x/>"),
    });
    expect(docxTables(bytes)[0]!.rows[1]).toEqual(["Rua A & B", "Centro", "91,6148"]);
  });

  it("recusa arquivo que não é docx", () => {
    expect(() => docxTables(zipSync({ "a.txt": strToU8("a") }))).toThrow(/docx/);
  });

  it("troca o link do Dropbox por download direto", () => {
    expect(directDownloadUrl("https://www.dropbox.com/scl/fi/abc/anexo.docx?rlkey=k&dl=0")).toBe(
      "https://www.dropbox.com/scl/fi/abc/anexo.docx?rlkey=k&dl=1",
    );
    expect(directDownloadUrl("https://exemplo.gov.br/a.docx")).toBe(
      "https://exemplo.gov.br/a.docx",
    );
  });
});
