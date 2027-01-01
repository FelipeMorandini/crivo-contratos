import { GENERAL, routeQuestion, runAnswerAgent } from '../agents/answer-agent.js';
import { NOT_IN_MANUAL } from '../agents/method.js';
import type { ChatModel } from '../agents/model.js';
import { citedCodes } from '../domain/citations.js';
import type { Guideline, Specialist } from '../domain/types.js';
import type { GuidelineSearch } from '../knowledge/search.js';
import { event, type TraceSink, type TracerFactory } from '../observability/trace.js';

export interface AskDeps {
  model: ChatModel;
  search: GuidelineSearch;
  specialists: Specialist[];
  tracer: TracerFactory;
  sink: TraceSink;
}

export interface Answer {
  answer: string;
  /** Falso quando a resposta é a frase fixa de que o manual não trata do assunto. */
  grounded: boolean;
  /** Quem respondeu: o id do especialista ou "geral". */
  specialist: string;
  citations: Guideline[];
}

/**
 * Uma resposta só vale se citar ao menos uma diretriz e se todas as citadas tiverem sido
 * entregues nesta consulta (RF-020). Devolve as diretrizes citadas, ou null.
 */
export function groundedCitations(answer: string, delivered: ReadonlyMap<string, Guideline>): Guideline[] | null {
  if (!answer || answer.includes(NOT_IN_MANUAL)) return null;
  const codes = citedCodes(answer);
  if (codes.length === 0) return null;
  const guidelines = codes.map((code) => delivered.get(code));
  return guidelines.every((guideline): guideline is Guideline => guideline !== undefined) ? guidelines : null;
}

/**
 * Pergunta ao manual (RF-019): o roteador escolhe o especialista, que busca na sua área e
 * responde. Se a resposta dele não se sustenta, o generalista tenta em todas as áreas: um
 * encaminhamento errado não pode virar "o manual não trata disso".
 */
export async function askManual(deps: AskDeps, question: string): Promise<Answer> {
  const routed = await routeQuestion(deps.model, deps.specialists, question, { callbacks: [deps.tracer('roteador')] });
  const attempts: (Specialist | null)[] = routed ? [routed, null] : [null];

  for (const specialist of attempts) {
    const who = specialist?.id ?? GENERAL;
    const delivered = new Map<string, Guideline>();
    const ledger = { deliver: (guidelines: Guideline[]) => guidelines.forEach((guideline) => delivered.set(guideline.code, guideline)) };
    const answer = await runAnswerAgent({ model: deps.model, specialist, search: deps.search, ledger, question }, { callbacks: [deps.tracer(who)] });
    const citations = groundedCitations(answer, delivered);
    deps.sink.record(
      event({ kind: 'conferencia', agent: who, name: citations ? 'resposta com fonte' : 'resposta sem fonte', detail: { citadas: citedCodes(answer), entregues: [...delivered.keys()] } }),
    );
    if (citations) return { answer, grounded: true, specialist: who, citations };
  }
  return { answer: NOT_IN_MANUAL, grounded: false, specialist: routed?.id ?? GENERAL, citations: [] };
}
