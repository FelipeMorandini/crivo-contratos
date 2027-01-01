import { createAgent } from 'langchain';
import * as z from 'zod';
import type { Specialist } from '../domain/types.js';
import type { GuidelineSearch } from '../knowledge/search.js';
import { messageText, type RunOptions } from './messages.js';
import { ASK_METHOD } from './method.js';
import type { ChatModel } from './model.js';
import { createSearchTool, type EvidenceLedger, type SearchToolState } from './tools.js';

const GENERAL = 'geral';

const ROUTER_PROMPT = `Você encaminha perguntas de advogados ao especialista do escritório que cuida do assunto. Escolha o especialista pela descrição da área. Se a pergunta não cabe em nenhuma área, ou cabe em mais de uma, responda "${GENERAL}".`;

/** Escolhe o especialista para uma pergunta. Devolve null (generalista) se a escolha falhar. */
export async function routeQuestion(model: ChatModel, specialists: Specialist[], question: string, options: RunOptions = {}): Promise<Specialist | null> {
  const ids = specialists.map((specialist) => specialist.id);
  const schema = z.object({ especialista: z.enum([GENERAL, ...ids]) });
  const roster = specialists.map((specialist) => `- ${specialist.id}: ${specialist.description}`).join('\n');
  try {
    const output = await model.withStructuredOutput(schema, { method: 'jsonSchema' }).invoke(
      [
        { role: 'system', content: ROUTER_PROMPT },
        { role: 'user', content: `Especialistas:\n${roster}\n\nPergunta: ${question}` },
      ],
      { callbacks: options.callbacks ?? [], runName: 'roteador' },
    );
    return specialists.find((specialist) => specialist.id === output?.especialista) ?? null;
  } catch {
    return null;
  }
}

export interface AnswerRun {
  model: ChatModel;
  /** O especialista que responde; null para o generalista, que busca em todas as áreas. */
  specialist: Specialist | null;
  search: GuidelineSearch;
  ledger: Pick<EvidenceLedger, 'deliver'>;
  question: string;
}

/** Responde a uma pergunta sobre o manual, buscando nele. Quem chama confere as citações. */
export async function runAnswerAgent(run: AnswerRun, options: RunOptions = {}): Promise<string> {
  const state: SearchToolState = {};
  const scope = run.specialist ? `\n\nVocê é o ${run.specialist.name.toLowerCase()} do escritório. Sua área: ${run.specialist.description}` : '';
  const agent = createAgent({
    model: run.model,
    name: run.specialist?.id ?? GENERAL,
    systemPrompt: `${ASK_METHOD}${scope}`,
    tools: [createSearchTool(run.search, run.ledger, { ...(run.specialist ? { area: run.specialist.area } : {}), state })],
  });
  const result = await agent.invoke({ messages: [{ role: 'user', content: run.question }] }, { callbacks: options.callbacks ?? [], recursionLimit: 16, runName: `consulta:${run.specialist?.id ?? GENERAL}` });
  if (state.failure) throw new Error(`busca no manual indisponível: ${state.failure.message}`);
  return messageText(result.messages.at(-1));
}
