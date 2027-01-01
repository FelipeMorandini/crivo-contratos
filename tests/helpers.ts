/** Dublês usados pelos testes de unidade: modelo roteirizado e busca em memória. Sem rede. */
import { readFileSync } from 'node:fs';
import type { CallbackManagerForLLMRun } from '@langchain/core/callbacks/manager';
import { BaseChatModel } from '@langchain/core/language_models/chat_models';
import { AIMessage, type BaseMessage } from '@langchain/core/messages';
import type { ChatResult } from '@langchain/core/outputs';
import { RunnableLambda } from '@langchain/core/runnables';
import { loadSpecialists } from '../src/agents/specialists.js';
import { segmentContract } from '../src/contracts/segment.js';
import { words } from '../src/domain/text.js';
import type { Clause, Guideline, GuidelineHit, Manual, Specialist } from '../src/domain/types.js';
import type { GuidelineSearch, SearchOptions } from '../src/knowledge/search.js';
import { loadManual } from '../src/manual/parser.js';
import { MemoryTrace, tracerFactory } from '../src/observability/trace.js';

export const manual: Manual = loadManual('manual');
export const specialists: Specialist[] = loadSpecialists('especialistas');
export const guideline = (code: string): Guideline => {
  const found = manual.guidelines.find((item) => item.code === code);
  if (!found) throw new Error(`diretriz ${code} não existe no manual`);
  return found;
};
export const exampleText = (name: string): string => readFileSync(`exemplos/${name}.txt`, 'utf8');
export const exampleClauses = (name: string): Clause[] => segmentContract(exampleText(name));

export const PRICE = { input: 0.1, output: 0.5 };

/** Rastro em memória com a fábrica de callbacks já ligada a ele. */
export function tracing() {
  const sink = new MemoryTrace();
  return { sink, tracer: tracerFactory(sink, PRICE) };
}

/** Busca por palavras em comum, em memória, no lugar do Weaviate. Registra as consultas recebidas. */
export class MemorySearch implements GuidelineSearch {
  readonly calls: { query: string; area?: string; limit?: number }[] = [];
  /** Se definido, toda busca falha com este erro. */
  failure: Error | undefined;

  constructor(private readonly guidelines: Guideline[] = manual.guidelines) {}

  async search(query: string, options: SearchOptions = {}): Promise<GuidelineHit[]> {
    this.calls.push({ query, ...options });
    if (this.failure) throw this.failure;
    const wanted = new Set(words(query));
    return this.guidelines
      .filter((item) => !options.area || item.area === options.area)
      .map((item) => ({ guideline: item, score: words(`${item.code} ${item.title} ${item.title} ${item.text}`).filter((word) => wanted.has(word)).length }))
      .filter((hit) => hit.score > 0)
      .sort((a, b) => b.score - a.score)
      .slice(0, options.limit ?? 4);
  }
}

export interface ScriptRequest {
  /** O prompt de sistema da chamada. */
  system: string;
  /** O texto da primeira mensagem do usuário. */
  user: string;
  messages: BaseMessage[];
  /** Nomes das ferramentas oferecidas ao modelo nesta chamada. */
  tools: string[];
  /** Quantas vezes o modelo já respondeu nesta conversa. */
  turn: number;
  /** O resultado da última ferramenta chamada, se houver. */
  lastToolResult: string;
  structured: boolean;
}

export type ToolCallSpec = { name: string; args: Record<string, unknown> };
/** Texto final, chamadas de ferramenta, um objeto (saída estruturada) ou um erro a lançar. */
export type ScriptReply = string | { calls: ToolCallSpec[] } | { json: unknown } | Error;
export type Script = (request: ScriptRequest) => ScriptReply;

const textOf = (message: BaseMessage | undefined): string => {
  const content = message?.content;
  if (typeof content === 'string') return content;
  return Array.isArray(content) ? content.map((block) => ('text' in block ? String(block.text) : '')).join('') : '';
};

/**
 * Modelo de conversa cujo comportamento é uma função escrita pelo teste. Entra no lugar do
 * ChatAnthropic: o agente do LangChain roda o laço de ferramentas de verdade sobre ele.
 */
export class ScriptedChatModel extends BaseChatModel {
  private tools: string[] = [];
  private structured = false;

  constructor(
    private readonly script: Script,
    /** Todas as chamadas recebidas, em ordem, compartilhadas entre as cópias criadas por bindTools. */
    readonly requests: ScriptRequest[] = [],
  ) {
    super({});
  }

  _llmType(): string {
    return 'scripted';
  }

  private copy(change: { tools?: string[]; structured?: boolean }): ScriptedChatModel {
    const next = new ScriptedChatModel(this.script, this.requests);
    next.tools = change.tools ?? this.tools;
    next.structured = change.structured ?? this.structured;
    return next;
  }

  override bindTools(tools: unknown[]): ScriptedChatModel {
    return this.copy({ tools: tools.map((item) => String((item as { name?: string }).name ?? '')) });
  }

  override withStructuredOutput(): never {
    const model = this.copy({ structured: true });
    return RunnableLambda.from(async (input: unknown, config) => JSON.parse(textOf(await model.invoke(input as never, config)))) as never;
  }

  async _generate(messages: BaseMessage[], _options: this['ParsedCallOptions'], _runManager?: CallbackManagerForLLMRun): Promise<ChatResult> {
    const request: ScriptRequest = {
      system: textOf(messages.find((message) => message.getType() === 'system')),
      user: textOf(messages.find((message) => message.getType() === 'human')),
      messages,
      tools: this.tools,
      turn: messages.filter((message) => message.getType() === 'ai').length,
      lastToolResult: textOf(messages.filter((message) => message.getType() === 'tool').at(-1)),
      structured: this.structured,
    };
    this.requests.push(request);
    const reply = this.script(request);
    if (reply instanceof Error) throw reply;

    const usage_metadata = { input_tokens: 1000, output_tokens: 100, total_tokens: 1100, input_token_details: { cache_read: 600, cache_creation: 0 } };
    const response_metadata = { model: 'roteirizado', stop_reason: typeof reply === 'object' && 'calls' in reply ? 'tool_use' : 'end_turn' };
    const message =
      typeof reply === 'string'
        ? new AIMessage({ content: reply, usage_metadata, response_metadata })
        : 'calls' in reply
          ? new AIMessage({ content: '', tool_calls: reply.calls.map((call, index) => ({ ...call, id: `call_${this.requests.length}_${index}`, type: 'tool_call' as const })), usage_metadata, response_metadata })
          : new AIMessage({ content: JSON.stringify(reply.json), usage_metadata, response_metadata });
    return { generations: [{ message, text: textOf(message) }] };
  }
}

/** Qual agente está chamando, pelo prompt de sistema. */
export function caller(request: ScriptRequest): 'triagem' | 'resumo' | 'roteador' | 'consulta' | string {
  if (request.system.startsWith('Você distribui as cláusulas')) return 'triagem';
  if (request.system.startsWith('Você escreve o resumo')) return 'resumo';
  if (request.system.startsWith('Você encaminha perguntas')) return 'roteador';
  if (request.system.startsWith('Você responde a perguntas')) return 'consulta';
  const area = /# Sua área: (.+)/.exec(request.system)?.[1] ?? '';
  return specialists.find((specialist) => specialist.name === area)?.id ?? (area === 'Especialista societário' ? 'societario' : 'desconhecido');
}

export const finding = (args: { tipo?: string; clausula?: string; trecho?: string; diretriz: string; explicacao?: string; sugestao?: string }): ToolCallSpec => ({
  name: 'registrar_achado',
  args: { tipo: 'desvio', clausula: '', trecho: '', explicacao: 'O contrato prevê menos do que a diretriz exige.', sugestao: 'Adotar a redação sugerida pela diretriz.', ...args },
});
