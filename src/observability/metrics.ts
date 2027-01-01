import { Counter, Histogram, Registry } from 'prom-client';
import { TOOL, TRACE, type TraceEvent, type TraceSink } from '../domain/trace.js';

/**
 * Métricas no formato Prometheus (RF-022). Um registro por aplicação, e não o global da
 * biblioteca, para que cada teste comece do zero.
 *
 * Os rótulos são identificadores (rota, agente, resultado). Nenhum recebe texto de contrato.
 */
export class Metrics {
  readonly registry = new Registry();

  private readonly http = new Counter({ name: 'crivo_http_requests_total', help: 'Requisições HTTP', labelNames: ['method', 'route', 'status'], registers: [this.registry] });
  private readonly httpDuration = new Histogram({ name: 'crivo_http_request_duration_seconds', help: 'Duração das requisições HTTP', labelNames: ['method', 'route'], buckets: [0.01, 0.05, 0.25, 1, 5], registers: [this.registry] });
  private readonly reviews = new Counter({ name: 'crivo_reviews_total', help: 'Revisões encerradas, por resultado', labelNames: ['status'], registers: [this.registry] });
  private readonly reviewDuration = new Histogram({ name: 'crivo_review_duration_seconds', help: 'Duração das revisões', buckets: [5, 15, 30, 60, 120, 300], registers: [this.registry] });
  private readonly llmCalls = new Counter({ name: 'crivo_llm_calls_total', help: 'Chamadas ao modelo, por agente', labelNames: ['agent'], registers: [this.registry] });
  private readonly llmTokens = new Counter({ name: 'crivo_llm_tokens_total', help: 'Tokens, por agente e tipo', labelNames: ['agent', 'type'], registers: [this.registry] });
  private readonly llmCost = new Counter({ name: 'crivo_llm_cost_usd_total', help: 'Custo estimado do modelo em dólares, por agente', labelNames: ['agent'], registers: [this.registry] });
  private readonly llmDuration = new Histogram({ name: 'crivo_llm_call_duration_seconds', help: 'Duração das chamadas ao modelo', labelNames: ['agent'], buckets: [0.5, 1, 2, 5, 10, 30], registers: [this.registry] });
  private readonly searches = new Counter({ name: 'crivo_manual_searches_total', help: 'Buscas no manual, por origem', labelNames: ['origin'], registers: [this.registry] });
  private readonly findings = new Counter({ name: 'crivo_findings_total', help: 'Achados propostos pelos especialistas, por resultado da conferência', labelNames: ['specialist', 'result'], registers: [this.registry] });
  private readonly errors = new Counter({ name: 'crivo_agent_errors_total', help: 'Erros em chamadas de modelo, ferramenta ou especialista', labelNames: ['agent'], registers: [this.registry] });
  private readonly questions = new Counter({ name: 'crivo_questions_total', help: 'Consultas ao manual, por resultado', labelNames: ['result'], registers: [this.registry] });

  /** Atualiza as métricas de agentes a partir dos eventos de rastro: uma fonte só para os dois. */
  readonly sink: TraceSink = { record: (item) => this.observe(item) };

  private observe(item: TraceEvent): void {
    if (item.kind === 'modelo') {
      this.llmCalls.inc({ agent: item.agent });
      this.llmTokens.inc({ agent: item.agent, type: 'input' }, item.usage.inputTokens);
      this.llmTokens.inc({ agent: item.agent, type: 'output' }, item.usage.outputTokens);
      this.llmTokens.inc({ agent: item.agent, type: 'cache_read' }, item.usage.cacheReadTokens);
      this.llmTokens.inc({ agent: item.agent, type: 'cache_write' }, item.usage.cacheWriteTokens);
      this.llmCost.inc({ agent: item.agent }, item.costUsd);
      this.llmDuration.observe({ agent: item.agent }, item.durationMs / 1000);
    } else if (item.kind === 'recuperacao') {
      this.searches.inc({ origin: 'inicial' });
    } else if (item.kind === 'ferramenta' && item.name === TOOL.search) {
      this.searches.inc({ origin: 'agente' });
    } else if (item.kind === 'conferencia' && item.name === TRACE.checkedFindings) {
      this.findings.inc({ specialist: item.agent, result: 'aceito' }, Number(item.detail.aceitos ?? 0));
      this.findings.inc({ specialist: item.agent, result: 'reprovado' }, Number(item.detail.reprovados ?? 0));
    } else if (item.kind === 'erro') {
      this.errors.inc({ agent: item.agent });
    }
  }

  httpRequest(method: string, route: string, status: number, seconds: number): void {
    this.http.inc({ method, route, status: String(status) });
    this.httpDuration.observe({ method, route }, seconds);
  }

  reviewFinished(status: string, seconds: number): void {
    this.reviews.inc({ status });
    this.reviewDuration.observe(seconds);
  }

  questionAnswered(grounded: boolean): void {
    this.questions.inc({ result: grounded ? 'respondida' : 'fora_do_manual' });
  }

  searchFromApi(): void {
    this.searches.inc({ origin: 'api' });
  }

  render(): Promise<string> {
    return this.registry.metrics();
  }
}
