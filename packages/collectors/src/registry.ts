import type { Collector } from "./types";
import { pncpContratacoesCollector, pncpContratosCollector } from "./pncp";
import {
  siconfiComparisonCollector,
  siconfiDcaCollector,
  siconfiRgfCollector,
  siconfiRreoCollector,
} from "./siconfi";
import { licitaconContratosCollector, licitaconLicitacoesCollector } from "./licitacon";
import { licitaconPrecosCollector } from "./licitacon-precos";
import { cesproLegislacaoCollector } from "./cespro";
import { ibgeAgregadosCollector } from "./ibge";
import { atendeDespesasCollector, atendePessoalCollector } from "./atende";

/**
 * Registro de coletores. Só entram fontes com endpoints confirmados em documentação oficial
 * (ver docs/DATA_SOURCES.md). As tarefas nascem desligadas e são ligadas no painel depois da
 * primeira coleta de teste no VPS.
 */
export const COLLECTORS: Collector[] = [
  pncpContratacoesCollector as Collector,
  pncpContratosCollector as Collector,
  siconfiRreoCollector as Collector,
  siconfiRgfCollector as Collector,
  siconfiComparisonCollector as Collector,
  siconfiDcaCollector as Collector,
  licitaconLicitacoesCollector as Collector,
  licitaconContratosCollector as Collector,
  licitaconPrecosCollector as Collector,
  cesproLegislacaoCollector as Collector,
  ibgeAgregadosCollector as Collector,
  atendeDespesasCollector as Collector,
  atendePessoalCollector as Collector,
];

export function getCollector(key: string): Collector | undefined {
  return COLLECTORS.find((c) => c.key === key);
}
