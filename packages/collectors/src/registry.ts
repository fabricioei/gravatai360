import type { Collector } from "./types";

/**
 * Registro de coletores. Vazio por enquanto: coletores só entram após a investigação
 * e validação da fonte (Fase 3). Nenhum endpoint é presumido.
 */
export const COLLECTORS: Collector[] = [];

export function getCollector(key: string): Collector | undefined {
  return COLLECTORS.find((c) => c.key === key);
}
