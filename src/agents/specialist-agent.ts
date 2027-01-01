import { HumanMessage } from '@langchain/core/messages';
import { createAgent } from 'langchain';
import type { Clause, Guideline, Party, Specialist } from '../domain/types.js';
import type { GuidelineSearch } from '../knowledge/search.js';
import { messageText, renderContract, type RunOptions } from './messages.js';
import { REVIEW_METHOD, specialistSystemPrompt } from './method.js';
import type { ChatModel } from './model.js';
import { createRegisterTool, createSearchTool, formatGuidelines, type EvidenceLedger, type SearchToolState } from './tools.js';

/** Quantas diretrizes a recuperação inicial traz para cada cláusula atribuída. */
export const INITIAL_PER_CLAUSE = 3;
/** Teto de passos do laço do agente (cada chamada de modelo e cada rodada de ferramentas é um passo). */
const MAX_STEPS = 40;

export interface InitialRetrieval {
  clause: string;
  guidelines: Guideline[];
  durationMs: number;
}

/**
 * Recuperação inicial, feita por código: para cada cláusula atribuída, as diretrizes mais
 * próximas na área do especialista. Garante uma cobertura mínima que não depende de o
 * modelo decidir buscar (RF-008).
 */
export async function retrieveInitial(search: GuidelineSearch, clauses: Clause[], assigned: string[], area: string): Promise<InitialRetrieval[]> {
  const targets = clauses.filter((clause) => assigned.includes(clause.number));
  return Promise.all(
    targets.map(async (clause) => {
      const started = Date.now();
      const hits = await search.search(clause.text, { area, limit: INITIAL_PER_CLAUSE });
      return { clause: clause.number, guidelines: hits.map((hit) => hit.guideline), durationMs: Date.now() - started };
    }),
  );
}

export interface ReviewRequest {
  party: Party;
  clauses: Clause[];
  /** Números das cláusulas atribuídas a este especialista. */
  assigned: string[];
  initial: InitialRetrieval[];
  /** Diretrizes obrigatórias da área. */
  mandatory: Guideline[];
}

/** A mensagem que abre o trabalho do especialista. Pura, para poder ser testada. */
export function buildReviewRequest(request: ReviewRequest): string {
  const delivered = new Map<string, Guideline>();
  for (const item of request.initial) for (const guideline of item.guidelines) delivered.set(guideline.code, guideline);
  const optional = [...delivered.values()].filter((guideline) => !request.mandatory.some((item) => item.code === guideline.code));

  const perClause = request.initial
    .map((item) => `- cláusula ${item.clause}: ${item.guidelines.map((guideline) => guideline.code).join(', ') || 'nenhuma diretriz próxima; busque no manual'}`)
    .join('\n');

  const sections = [
    `Parte que o escritório representa: ${request.party.toUpperCase()}.`,
    renderContract(request.clauses),
    request.assigned.length > 0
      ? `Cláusulas atribuídas a você: ${request.assigned.join(', ')}.\n\nDiretrizes mais próximas de cada uma:\n${perClause}`
      : 'Nenhuma cláusula foi atribuída a você. Verifique apenas as diretrizes obrigatórias.',
    optional.length > 0 ? `<diretrizes>\n${formatGuidelines(optional)}\n</diretrizes>` : '',
    request.mandatory.length > 0
      ? `<diretrizes_obrigatorias>\n${formatGuidelines(request.mandatory)}\n</diretrizes_obrigatorias>`
      : 'Sua área não tem diretriz obrigatória.',
  ];
  return sections.filter(Boolean).join('\n\n');
}

export interface SpecialistRun {
  model: ChatModel;
  specialist: Specialist;
  request: ReviewRequest;
  search: GuidelineSearch;
  ledger: EvidenceLedger;
}

/**
 * Executa um especialista: um agente do LangChain com as ferramentas de busca e de registro.
 * Os achados ficam no ledger; o que volta daqui é só a nota final do agente.
 */
export async function runSpecialistAgent(run: SpecialistRun, options: RunOptions = {}): Promise<{ note: string }> {
  const state: SearchToolState = {};
  const agent = createAgent({
    model: run.model,
    name: run.specialist.id,
    systemPrompt: specialistSystemPrompt(REVIEW_METHOD, run.specialist),
    tools: [createSearchTool(run.search, run.ledger, { area: run.specialist.area, state }), createRegisterTool(run.ledger)],
  });

  // O contrato é relido a cada volta do laço; o ponto de cache faz as voltas seguintes custarem um décimo.
  const opening = new HumanMessage({ content: [{ type: 'text', text: buildReviewRequest(run.request), cache_control: { type: 'ephemeral' } }] });
  const result = await agent.invoke({ messages: [opening] }, { callbacks: options.callbacks ?? [], recursionLimit: MAX_STEPS, runName: `especialista:${run.specialist.id}` });

  // Sem o manual o especialista não tem como trabalhar: melhor falhar do que devolver "nada encontrado".
  if (state.failure) throw new Error(`busca no manual indisponível: ${state.failure.message}`);
  return { note: messageText(result.messages.at(-1)) };
}
