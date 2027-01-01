import type { Usage } from './types.js';

/** O rastro de uma execução: os tipos e os nomes que mais de um módulo precisa conhecer. Puro. */

export const TRACE_KINDS = ['etapa', 'modelo', 'ferramenta', 'recuperacao', 'conferencia', 'erro'] as const;
export type TraceKind = (typeof TRACE_KINDS)[number];

export type TraceDetail = Record<string, string | number | boolean | string[]>;

/** Um passo de uma execução: uma chamada de modelo, uma busca, uma conferência, uma etapa. */
export interface TraceEvent {
  at: string;
  kind: TraceKind;
  /** Quem fez: "triagem", o id de um especialista, "resumo", "pipeline". */
  agent: string;
  name: string;
  durationMs: number;
  usage: Usage;
  costUsd: number;
  detail: TraceDetail;
}

export interface TraceSink {
  record(event: TraceEvent): void;
}

/** Nomes das ferramentas dos agentes. Quem as cria, quem as rastreia e quem as conta usam estes. */
export const TOOL = { search: 'buscar_no_manual', register: 'registrar_achado' } as const;

/** Nomes de eventos que as métricas e a avaliação procuram no rastro. */
export const TRACE = {
  initialRetrieval: 'recuperação inicial',
  rejectedFinding: 'achado reprovado',
  checkedFindings: 'achados conferidos',
  specialistFailed: 'especialista falhou',
} as const;
