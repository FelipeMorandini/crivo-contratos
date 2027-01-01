import { describeModelError, type ChatModel } from '../agents/model.js';
import { retrieveInitial, runSpecialistAgent } from '../agents/specialist-agent.js';
import { writeSummary } from '../agents/summary.js';
import { triage } from '../agents/triage.js';
import { citesOnly } from '../domain/citations.js';
import { TRACE } from '../domain/trace.js';
import type { Clause, Finding, Guideline, Manual, Party, ReviewStatus, Specialist } from '../domain/types.js';
import { anchoredToManual, type GuidelineSearch } from '../knowledge/search.js';
import { event, type TraceSink, type TracerFactory } from '../observability/trace.js';
import { completionNote, consolidate, fallbackSummary, type AcceptedFinding } from './consolidate.js';
import { ReviewLedger } from './ledger.js';

export type ReviewStep = 'triagem' | 'especialistas' | 'consolidacao' | 'resumo';

/** O que a revisão publica enquanto roda (RF-017). */
export type ProgressEvent =
  | { type: 'etapa'; step: ReviewStep; status: 'inicio' | 'fim' }
  | { type: 'especialista'; id: string; name: string; status: 'inicio' | 'fim' | 'falha'; findings?: number; message?: string };

export interface ReviewDeps {
  model: ChatModel;
  search: GuidelineSearch;
  specialists: Specialist[];
  /** O manual carregado dos arquivos: é dele que saem as diretrizes obrigatórias de cada área. */
  manual: Manual;
  tracer: TracerFactory;
  sink: TraceSink;
  newId: () => string;
}

export interface ReviewOutcome {
  status: Exclude<ReviewStatus, 'em_andamento'>;
  findings: Finding[];
  summary: string;
  failures: { specialist: string; message: string }[];
  /** Cláusulas atribuídas a cada especialista pela triagem. */
  assignments: Record<string, string[]>;
  triageFallback: boolean;
  /** Registros que a conferência reprovou. */
  rejected: number;
}

interface SpecialistResult {
  accepted: AcceptedFinding[];
  delivered: Map<string, Guideline>;
  rejected: number;
}

/**
 * A revisão de um contrato, de ponta a ponta: triagem, especialistas em paralelo (cada um com
 * recuperação inicial e conferência), consolidação e resumo.
 *
 * A falha de um especialista não interrompe os demais (RF-013). Só chega ao resultado o que
 * passou pela conferência do ledger.
 */
export async function reviewContract(deps: ReviewDeps, contract: { party: Party; clauses: Clause[] }, onProgress: (event: ProgressEvent) => void = () => {}): Promise<ReviewOutcome> {
  const { clauses, party } = contract;
  // O índice acha; quem diz o texto, a severidade e a obrigatoriedade é o manual carregado (RF-011).
  const search = anchoredToManual(deps.search, deps.manual);
  const step = async <T>(name: ReviewStep, work: () => Promise<T>): Promise<T> => {
    onProgress({ type: 'etapa', step: name, status: 'inicio' });
    const started = Date.now();
    try {
      return await work();
    } finally {
      deps.sink.record(event({ kind: 'etapa', agent: 'pipeline', name, durationMs: Date.now() - started }));
      onProgress({ type: 'etapa', step: name, status: 'fim' });
    }
  };

  const triaged = await step('triagem', async () => {
    const result = await triage(deps.model, deps.specialists, clauses, { callbacks: [deps.tracer('triagem')] });
    deps.sink.record(
      event({
        kind: 'conferencia',
        agent: 'triagem',
        name: result.fallback ? 'triagem falhou: tudo a todos' : 'cláusulas distribuídas',
        detail: Object.fromEntries([...result.assignments].map(([id, numbers]) => [id, numbers])),
      }),
    );
    return result;
  });

  const failures: ReviewOutcome['failures'] = [];
  /** O que o especialista registrou e o que a conferência barrou, gravado no rastro. */
  const collect = (specialist: Specialist, ledger: ReviewLedger): SpecialistResult => {
    for (const rejection of ledger.rejected) {
      deps.sink.record(
        event({
          kind: 'conferencia',
          agent: specialist.id,
          name: TRACE.rejectedFinding,
          detail: { tipo: rejection.proposal.kind, clausula: rejection.proposal.clause, diretriz: rejection.proposal.guideline, trecho: rejection.proposal.excerpt, motivo: rejection.reason },
        }),
      );
    }
    deps.sink.record(event({ kind: 'conferencia', agent: specialist.id, name: TRACE.checkedFindings, detail: { aceitos: ledger.accepted.length, reprovados: ledger.rejected.length } }));
    return { accepted: ledger.accepted.map((finding) => ({ ...finding, specialist: specialist.id })), delivered: ledger.delivered, rejected: ledger.rejected.length };
  };

  const runOne = async (specialist: Specialist): Promise<SpecialistResult | null> => {
    const assigned = triaged.assignments.get(specialist.id) ?? [];
    const mandatory = deps.manual.guidelines.filter((guideline) => guideline.area === specialist.area && guideline.mandatory);
    // Sem cláusula atribuída e sem diretriz obrigatória não há o que este especialista verificar.
    if (assigned.length === 0 && mandatory.length === 0) return null;

    onProgress({ type: 'especialista', id: specialist.id, name: specialist.name, status: 'inicio' });
    const ledger = new ReviewLedger(clauses);
    try {
      const initial = await retrieveInitial(search, clauses, assigned, specialist.area);
      for (const item of initial) {
        ledger.deliver(item.guidelines);
        deps.sink.record(
          event({ kind: 'recuperacao', agent: specialist.id, name: TRACE.initialRetrieval, durationMs: item.durationMs, detail: { clausula: item.clause, diretrizes: item.guidelines.map((guideline) => guideline.code) } }),
        );
      }
      ledger.deliver(mandatory);

      await runSpecialistAgent(
        { model: deps.model, specialist, request: { party, clauses, assigned, initial, mandatory }, search, ledger },
        { callbacks: [deps.tracer(specialist.id)] },
      );

      const result = collect(specialist, ledger);
      onProgress({ type: 'especialista', id: specialist.id, name: specialist.name, status: 'fim', findings: ledger.accepted.length });
      return result;
    } catch (error) {
      const message = describeModelError(error);
      failures.push({ specialist: specialist.id, message });
      deps.sink.record(event({ kind: 'erro', agent: specialist.id, name: TRACE.specialistFailed, detail: { mensagem: message } }));
      onProgress({ type: 'especialista', id: specialist.id, name: specialist.name, status: 'falha', message });
      // O que ele registrou antes de falhar já passou pela conferência e continua valendo.
      return collect(specialist, ledger);
    }
  };

  const results = await step('especialistas', () => Promise.all(deps.specialists.map(runOne)));
  const completed = results.filter((result): result is SpecialistResult => result !== null);

  const findings = await step('consolidacao', async () => {
    const guidelines = new Map<string, Guideline>();
    for (const result of completed) for (const [code, guideline] of result.delivered) guidelines.set(code, guideline);
    return consolidate(completed.flatMap((result) => result.accepted), guidelines, clauses, deps.newId);
  });

  // A revisão falha quando ninguém terminou e nada foi conferido; com ao menos um achado ou um especialista concluído, é parcial.
  const finished = completed.length - failures.length;
  const status: ReviewOutcome['status'] = failures.length === 0 ? 'concluida' : finished === 0 && findings.length === 0 ? 'falhou' : 'parcial';
  const note = completionNote(status, failures.map((failure) => failure.specialist));

  const summary = await step('resumo', async () => {
    if (status === 'falhou') return note;
    if (findings.length === 0) return [note, failures.length > 0 ? 'Nas áreas verificadas, a revisão não encontrou pontos de atenção.' : fallbackSummary(findings)].filter(Boolean).join(' ');
    let source = 'modelo';
    let text = '';
    try {
      text = await writeSummary(deps.model, findings, party, { callbacks: [deps.tracer('resumo')] });
    } catch {
      source = 'reserva: a chamada falhou';
    }
    // O parágrafo do modelo só vale se não citar diretriz que não esteja em um achado conferido (RF-012).
    if (source === 'modelo' && (!text || !citesOnly(text, findings.map((finding) => finding.guideline)))) source = 'reserva: citou diretriz sem achado';
    deps.sink.record(event({ kind: 'conferencia', agent: 'resumo', name: 'resumo conferido', detail: { origem: source } }));
    // O aviso de revisão parcial e as contagens vêm sempre do código; o modelo só escreve as prioridades.
    return [note, fallbackSummary(findings), source === 'modelo' ? text : ''].filter(Boolean).join(' ');
  });

  return {
    status,
    findings,
    summary,
    failures,
    assignments: Object.fromEntries(triaged.assignments),
    triageFallback: triaged.fallback,
    rejected: completed.reduce((sum, result) => sum + result.rejected, 0),
  };
}
