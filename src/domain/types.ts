/** Tipos do domínio. Este módulo não importa nenhum outro. */

export const SEVERITIES = ['alta', 'media', 'baixa'] as const;
export type Severity = (typeof SEVERITIES)[number];

export const SEVERITY_LABEL: Record<Severity, string> = { alta: 'alta', media: 'média', baixa: 'baixa' };

/** Uma posição do escritório sobre um tipo de cláusula. É a unidade indexada e citada. */
export interface Guideline {
  /** Código único no manual, como CT-01. */
  code: string;
  area: string;
  title: string;
  text: string;
  /** Gravidade de um desvio desta diretriz. Definida pelo escritório, nunca pelo modelo. */
  severity: Severity;
  /** Se a falta da cláusula, por si, é um problema. */
  mandatory: boolean;
  /** Título do documento do manual de onde veio. */
  document: string;
  version: number;
}

export interface ManualDocument {
  file: string;
  area: string;
  title: string;
  version: number;
  /** Data de vigência, AAAA-MM-DD. */
  effective: string;
  guidelines: Guideline[];
}

export interface Manual {
  documents: ManualDocument[];
  guidelines: Guideline[];
}

/** Diretriz devolvida por uma busca, com a pontuação da busca. */
export interface GuidelineHit {
  guideline: Guideline;
  score: number;
}

export interface Clause {
  /** Numeração original do contrato ("1", "7.2") ou "P3" quando o contrato não numera. */
  number: string;
  heading: string;
  /** Texto literal, como veio no contrato. */
  text: string;
}

export const PARTIES = ['contratante', 'contratada'] as const;
export type Party = (typeof PARTIES)[number];

export interface Contract {
  id: string;
  name: string;
  /** A parte que o escritório representa. */
  party: Party;
  text: string;
  clauses: Clause[];
  createdAt: string;
}

export const FINDING_KINDS = ['desvio', 'ausencia'] as const;
export type FindingKind = (typeof FINDING_KINDS)[number];

/** O que um especialista propõe. Ainda não foi conferido. */
export interface ProposedFinding {
  kind: FindingKind;
  /** Número da cláusula. Vazio em achado de ausência. */
  clause: string;
  /** Trecho literal do contrato. Vazio em achado de ausência. */
  excerpt: string;
  /** Código da diretriz. */
  guideline: string;
  explanation: string;
  suggestion: string;
}

export const DECISIONS = ['pendente', 'aceito', 'rejeitado'] as const;
export type Decision = (typeof DECISIONS)[number];

/** Achado conferido: trecho existe no contrato e a diretriz foi entregue ao especialista. */
export interface Finding extends ProposedFinding {
  id: string;
  specialist: string;
  severity: Severity;
  /** Cópia da diretriz no momento da revisão: o manual pode mudar depois. */
  guidelineTitle: string;
  guidelineText: string;
  decision: Decision;
  note: string;
}

export interface Specialist {
  id: string;
  name: string;
  area: string;
  /** O que a área cobre. Lida pela triagem e pelo roteador de consultas. */
  description: string;
  instructions: string;
}

export const REVIEW_STATUSES = ['em_andamento', 'concluida', 'parcial', 'falhou'] as const;
export type ReviewStatus = (typeof REVIEW_STATUSES)[number];

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  cacheReadTokens: number;
  cacheWriteTokens: number;
}

export const NO_USAGE: Usage = { inputTokens: 0, outputTokens: 0, cacheReadTokens: 0, cacheWriteTokens: 0 };

export function addUsage(a: Usage, b: Usage): Usage {
  return {
    inputTokens: a.inputTokens + b.inputTokens,
    outputTokens: a.outputTokens + b.outputTokens,
    cacheReadTokens: a.cacheReadTokens + b.cacheReadTokens,
    cacheWriteTokens: a.cacheWriteTokens + b.cacheWriteTokens,
  };
}
