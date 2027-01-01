import type { ChatModel } from '../agents/model.js';
import { describeModelError } from '../agents/model.js';
import { askManual } from '../consult/ask.js';
import { segmentContract } from '../contracts/segment.js';
import type { Manual, Party, ReviewStatus, Specialist } from '../domain/types.js';
import { anchoredToManual, type GuidelineSearch } from '../knowledge/search.js';
import type { Metrics } from '../observability/metrics.js';
import { MemoryTrace, fanOut, tracerFactory, type Price } from '../observability/trace.js';
import { reviewContract, type ProgressEvent } from '../review/pipeline.js';
import type { QuestionRecord, Store } from '../storage/store.js';

/** O que chega a quem acompanha uma revisão: o andamento e, no fim, o estado final. */
export type ReviewUpdate = ProgressEvent | { type: 'fim'; status: ReviewStatus };

export interface ServiceLogger {
  info(fields: Record<string, unknown>, message: string): void;
  error(fields: Record<string, unknown>, message: string): void;
}

export interface ServiceDeps {
  store: Store;
  search: GuidelineSearch;
  model: ChatModel;
  metrics: Metrics;
  specialists: Specialist[];
  manual: () => Manual;
  price: Price;
  newId: () => string;
  now: () => Date;
}

interface Running {
  updates: ReviewUpdate[];
  listeners: Set<(update: ReviewUpdate) => void>;
}

/**
 * Liga o pipeline ao que está em volta dele: banco, métricas, rastro e quem acompanha o
 * andamento. As revisões rodam em segundo plano; a requisição que as cria não espera.
 */
export class ReviewService {
  private readonly running = new Map<string, Running>();
  private readonly pending = new Set<Promise<void>>();

  constructor(
    private readonly deps: ServiceDeps,
    private readonly log: ServiceLogger,
  ) {}

  /**
   * Cria a revisão, inicia o pipeline e devolve o identificador imediatamente. O `log` é o da
   * requisição que pediu a revisão: os registros do trabalho em segundo plano levam o mesmo
   * identificador de requisição (RF-023).
   */
  start(input: { name: string; party: Party; text: string }, log: ServiceLogger = this.log): string {
    const { store, newId, now } = this.deps;
    const id = newId();
    const clauses = segmentContract(input.text);
    store.createReview({ id, name: input.name, party: input.party, text: input.text, clauses, createdAt: now().toISOString() });
    this.running.set(id, { updates: [], listeners: new Set() });
    // O log leva tamanhos e identificadores, nunca o texto do contrato (RF-023).
    log.info({ reviewId: id, clauses: clauses.length, chars: input.text.length, party: input.party }, 'revisão iniciada');

    const work = this.run(id, input.party, clauses, log).finally(() => this.pending.delete(work));
    this.pending.add(work);
    return id;
  }

  private async run(id: string, party: Party, clauses: ReturnType<typeof segmentContract>, log: ServiceLogger): Promise<void> {
    const { store, metrics, price, now } = this.deps;
    const started = Date.now();
    const memory = new MemoryTrace();
    const sink = fanOut(memory, store.traceSink(id), metrics.sink);
    let status: ReviewStatus = 'falhou';
    try {
      const outcome = await reviewContract(
        { model: this.deps.model, search: this.deps.search, specialists: this.deps.specialists, manual: this.deps.manual(), tracer: tracerFactory(sink, price), sink, newId: this.deps.newId },
        { party, clauses },
        (update) => this.publish(id, update),
      );
      const totals = memory.totals();
      store.completeReview(id, { ...outcome, ...totals }, now().toISOString());
      status = outcome.status;
      log.info(
        { reviewId: id, status, findings: outcome.findings.length, rejected: outcome.rejected, failures: outcome.failures.map((failure) => failure.specialist), modelCalls: totals.modelCalls, costUsd: Number(totals.costUsd.toFixed(6)), durationMs: Date.now() - started },
        'revisão encerrada',
      );
    } catch (error) {
      const message = describeModelError(error);
      store.failReview(id, message, now().toISOString());
      log.error({ reviewId: id, error: message, durationMs: Date.now() - started }, 'revisão falhou');
    } finally {
      metrics.reviewFinished(status, (Date.now() - started) / 1000);
      this.publish(id, { type: 'fim', status });
      this.running.delete(id);
    }
  }

  private publish(id: string, update: ReviewUpdate): void {
    const entry = this.running.get(id);
    if (!entry) return;
    entry.updates.push(update);
    for (const listener of entry.listeners) listener(update);
  }

  /**
   * Acompanha uma revisão: recebe o que já aconteceu e o que vier. Devolve a função que cancela
   * a inscrição, ou null se a revisão não está rodando (já terminou ou não existe).
   */
  subscribe(id: string, listener: (update: ReviewUpdate) => void): (() => void) | null {
    const entry = this.running.get(id);
    if (!entry) return null;
    entry.updates.forEach(listener);
    entry.listeners.add(listener);
    return () => entry.listeners.delete(listener);
  }

  /** Responde a uma pergunta sobre o manual e guarda pergunta, resposta e rastro. */
  async ask(question: string, log: ServiceLogger = this.log): Promise<QuestionRecord> {
    const { store, metrics, price, newId, now } = this.deps;
    const id = newId();
    const memory = new MemoryTrace();
    const sink = fanOut(memory, store.traceSink(id), metrics.sink);
    const result = await askManual({ model: this.deps.model, search: anchoredToManual(this.deps.search, this.deps.manual()), specialists: this.deps.specialists, tracer: tracerFactory(sink, price), sink }, question);
    const record: QuestionRecord = {
      id,
      question,
      answer: result.answer,
      grounded: result.grounded,
      specialist: result.specialist,
      citations: result.citations.map((guideline) => ({ code: guideline.code, title: guideline.title, text: guideline.text })),
      costUsd: memory.totals().costUsd,
      createdAt: now().toISOString(),
    };
    store.saveQuestion(record);
    metrics.questionAnswered(result.grounded);
    log.info({ questionId: id, grounded: result.grounded, specialist: result.specialist, citations: record.citations.map((item) => item.code) }, 'consulta respondida');
    return record;
  }

  /** Espera as revisões em andamento terminarem. Usado no desligamento e nos testes. */
  async whenIdle(): Promise<void> {
    while (this.pending.size > 0) await Promise.allSettled([...this.pending]);
  }
}
