import { BaseCallbackHandler } from '@langchain/core/callbacks/base';
import type { Serialized } from '@langchain/core/load/serializable';
import type { BaseMessage } from '@langchain/core/messages';
import type { LLMResult } from '@langchain/core/outputs';
import { citedCodes } from '../domain/citations.js';
import { NO_USAGE, addUsage, type Usage } from '../domain/types.js';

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

/** Dólares por milhão de tokens. */
export interface Price {
  input: number;
  output: number;
}

/** Leitura de cache custa 10% da entrada; gravação, 125%. */
const CACHE_READ = 0.1;
const CACHE_WRITE = 1.25;

export function costOf(usage: Usage, price: Price): number {
  const input = usage.inputTokens + usage.cacheReadTokens * CACHE_READ + usage.cacheWriteTokens * CACHE_WRITE;
  return (input * price.input + usage.outputTokens * price.output) / 1_000_000;
}

export function event(fields: Pick<TraceEvent, 'kind' | 'agent' | 'name'> & Partial<TraceEvent>): TraceEvent {
  return { at: new Date().toISOString(), durationMs: 0, usage: NO_USAGE, costUsd: 0, detail: {}, ...fields };
}

/** Guarda os eventos em memória e sabe somá-los. */
export class MemoryTrace implements TraceSink {
  readonly events: TraceEvent[] = [];

  record(item: TraceEvent): void {
    this.events.push(item);
  }

  totals(): { usage: Usage; costUsd: number; modelCalls: number } {
    const models = this.events.filter((item) => item.kind === 'modelo');
    return {
      usage: models.reduce((sum, item) => addUsage(sum, item.usage), NO_USAGE),
      costUsd: models.reduce((sum, item) => sum + item.costUsd, 0),
      modelCalls: models.length,
    };
  }
}

/** Repassa cada evento a vários destinos (memória, métricas, banco). */
export function fanOut(...sinks: TraceSink[]): TraceSink {
  return { record: (item) => sinks.forEach((sink) => sink.record(item)) };
}

interface UsageMetadata {
  input_tokens?: number;
  output_tokens?: number;
  input_token_details?: { cache_read?: number; cache_creation?: number };
}

/** No LangChain, input_tokens já inclui o que veio do cache; aqui os três ficam separados. */
function toUsage(metadata: UsageMetadata | undefined): Usage {
  const cacheReadTokens = metadata?.input_token_details?.cache_read ?? 0;
  const cacheWriteTokens = metadata?.input_token_details?.cache_creation ?? 0;
  return {
    inputTokens: Math.max(0, (metadata?.input_tokens ?? 0) - cacheReadTokens - cacheWriteTokens),
    outputTokens: metadata?.output_tokens ?? 0,
    cacheReadTokens,
    cacheWriteTokens,
  };
}

function textOf(output: unknown): string {
  if (typeof output === 'string') return output;
  const content = (output as { content?: unknown } | null)?.content;
  return typeof content === 'string' ? content : JSON.stringify(content ?? output ?? '');
}

function parseInput(input: string): Record<string, unknown> {
  try {
    const parsed: unknown = JSON.parse(input);
    return parsed && typeof parsed === 'object' ? (parsed as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

const str = (value: unknown): string => (typeof value === 'string' ? value : '');

/**
 * Callback do LangChain que transforma cada chamada de modelo e de ferramenta em um evento
 * de rastro, com duração, tokens e custo. Uma instância por agente.
 */
export class LangChainTracer extends BaseCallbackHandler {
  name = 'crivo-tracer';
  /** Sem isso o LangChain dispara os callbacks em segundo plano e a execução termina antes do rastro. */
  override awaitHandlers = true;

  private readonly started = new Map<string, { at: number; name: string; input: string }>();

  constructor(
    private readonly sink: TraceSink,
    private readonly price: Price,
    private readonly agent: string,
  ) {
    super();
  }

  override handleChatModelStart(_llm: Serialized, _messages: BaseMessage[][], runId: string): void {
    this.started.set(runId, { at: Date.now(), name: 'modelo', input: '' });
  }

  override handleLLMEnd(output: LLMResult, runId: string): void {
    const start = this.take(runId);
    const message = (output.generations[0]?.[0] as { message?: { usage_metadata?: UsageMetadata; response_metadata?: Record<string, unknown>; tool_calls?: { name: string }[] } } | undefined)?.message;
    const usage = toUsage(message?.usage_metadata);
    this.sink.record(
      event({
        kind: 'modelo',
        agent: this.agent,
        name: str(message?.response_metadata?.model) || 'modelo',
        durationMs: start.durationMs,
        usage,
        costUsd: costOf(usage, this.price),
        detail: {
          parada: str(message?.response_metadata?.stop_reason),
          ferramentas: (message?.tool_calls ?? []).map((call) => call.name),
        },
      }),
    );
  }

  override handleLLMError(error: Error, runId: string): void {
    const start = this.take(runId);
    this.sink.record(event({ kind: 'erro', agent: this.agent, name: 'modelo', durationMs: start.durationMs, detail: { mensagem: error.message } }));
  }

  override handleToolStart(_tool: Serialized, input: string, runId: string, _parent?: string, _tags?: string[], _metadata?: Record<string, unknown>, runName?: string): void {
    this.started.set(runId, { at: Date.now(), name: runName ?? 'ferramenta', input });
  }

  override handleToolEnd(output: unknown, runId: string): void {
    const start = this.take(runId);
    const input = parseInput(start.input);
    const result = textOf(output);
    const detail: TraceDetail =
      start.name === 'buscar_no_manual'
        ? { consulta: str(input.consulta), diretrizes: citedCodes(result) }
        : { tipo: str(input.tipo), clausula: str(input.clausula), diretriz: str(input.diretriz), trecho: str(input.trecho), resultado: result.split('\n')[0] ?? '' };
    this.sink.record(event({ kind: 'ferramenta', agent: this.agent, name: start.name, durationMs: start.durationMs, detail }));
  }

  override handleToolError(error: Error, runId: string): void {
    const start = this.take(runId);
    this.sink.record(event({ kind: 'erro', agent: this.agent, name: start.name, durationMs: start.durationMs, detail: { mensagem: error.message } }));
  }

  private take(runId: string): { durationMs: number; name: string; input: string } {
    const start = this.started.get(runId);
    this.started.delete(runId);
    return { durationMs: start ? Date.now() - start.at : 0, name: start?.name ?? 'desconhecido', input: start?.input ?? '' };
  }
}

/** Fábrica de callbacks por agente, para quem orquestra não precisar conhecer o preço. */
export type TracerFactory = (agent: string) => BaseCallbackHandler;

export function tracerFactory(sink: TraceSink, price: Price): TracerFactory {
  return (agent) => new LangChainTracer(sink, price, agent);
}
