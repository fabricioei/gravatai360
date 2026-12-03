/**
 * Lê o JSON de um arquivo enviado pelo painel. Se o texto não for JSON puro, tenta de novo a partir do
 * primeiro "{": cobre o arquivo gerado por `pnpm <comando> > arquivo.json` sem `-s`, em que o pnpm grava
 * um cabeçalho antes da saída do comando. Lança SyntaxError quando não há JSON válido.
 */
export function parseUploadedJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch (error) {
    const start = text.indexOf("{");
    if (start <= 0) throw error;
    return JSON.parse(text.slice(start));
  }
}
