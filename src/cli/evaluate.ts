/**
 * Avaliação com o modelo real (CS-1 a CS-6, RNF-02, RNF-03).
 *
 *   npm run avaliar                     todos os contratos e as consultas (gasta créditos)
 *   npm run avaliar -- --contrato saas  só um contrato; os demais resultados são mantidos
 *   npm run avaliar -- --sem-consultas  não refaz as consultas
 *   npm run avaliar -- --reavaliar      refaz o relatório a partir de docs/avaliacao.json, sem chamar o modelo
 */
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { parseArgs } from 'node:util';
import { describeModelError } from '../agents/model.js';
import { loadSpecialists } from '../agents/specialists.js';
import { loadConfig, loadEnvFile, type Config } from '../config.js';
import { askManual } from '../consult/ask.js';
import { segmentContract } from '../contracts/segment.js';
import { renderEvaluation } from '../evaluation/report.js';
import { scoreEvaluation, type ContractRun, type EvaluationData, type Gold, type QuestionRun } from '../evaluation/score.js';
import { loadManual } from '../manual/parser.js';
import { MemoryTrace, tracerFactory } from '../observability/trace.js';
import { reviewContract } from '../review/pipeline.js';
import { createContainer, type Container } from './container.js';

const GOLD = 'exemplos/gabarito.json';
const DATA = 'docs/avaliacao.json';
const REPORT = 'docs/avaliacao.md';

async function runContract(container: Container, config: Config, gold: Gold['contratos'][number]): Promise<ContractRun> {
  const clauses = segmentContract(readFileSync(`exemplos/${gold.arquivo}`, 'utf8'));
  const sink = new MemoryTrace();
  let next = 0;
  const started = Date.now();
  const outcome = await reviewContract(
    { model: container.model, search: container.index, specialists: container.specialists, manual: container.manual, tracer: tracerFactory(sink, config.price), sink, newId: () => `${gold.id}-${(next += 1)}` },
    { party: gold.parte, clauses },
  );
  const totals = sink.totals();
  return {
    id: gold.id,
    status: outcome.status,
    clauses,
    findings: outcome.findings,
    rejected: outcome.rejected,
    failures: outcome.failures,
    assignments: outcome.assignments,
    triageFallback: outcome.triageFallback,
    durationMs: Date.now() - started,
    costUsd: totals.costUsd,
    modelCalls: totals.modelCalls,
    usage: totals.usage,
    trace: sink.events.map(({ kind, agent, name, detail }) => ({ kind, agent, name, detail })),
  };
}

async function runQuestion(container: Container, config: Config, pergunta: string): Promise<QuestionRun> {
  const sink = new MemoryTrace();
  const started = Date.now();
  const result = await askManual({ model: container.model, search: container.index, specialists: container.specialists, tracer: tracerFactory(sink, config.price), sink }, pergunta);
  return { pergunta, answer: result.answer, grounded: result.grounded, specialist: result.specialist, citations: result.citations.map((item) => item.code), costUsd: sink.totals().costUsd, durationMs: Date.now() - started };
}

async function main(): Promise<number> {
  loadEnvFile();
  const config = loadConfig();
  const { values } = parseArgs({ options: { contrato: { type: 'string' }, reavaliar: { type: 'boolean', default: false }, 'sem-consultas': { type: 'boolean', default: false } } });
  const gold = JSON.parse(readFileSync(GOLD, 'utf8')) as Gold;
  const previous: EvaluationData | null = existsSync(DATA) ? (JSON.parse(readFileSync(DATA, 'utf8')) as EvaluationData) : null;

  let data: EvaluationData;
  if (values.reavaliar) {
    if (!previous) {
      console.error(`Não há ${DATA}. Rode a avaliação uma vez antes de reavaliar.`);
      return 2;
    }
    data = previous;
  } else {
    const selected = gold.contratos.filter((contract) => !values.contrato || contract.id === values.contrato);
    if (selected.length === 0) {
      console.error(`Contrato "${values.contrato}" não está no gabarito. Opções: ${gold.contratos.map((contract) => contract.id).join(', ')}.`);
      return 2;
    }
    const container = await createContainer(config, { storePath: ':memory:' });
    try {
      if ((await container.index.count()) !== container.manual.guidelines.length) {
        console.log('Indexando o manual...');
        await container.index.index(container.manual);
      }
      // Ao rodar um contrato só, os resultados anteriores dos outros são mantidos.
      const contracts = new Map((previous?.contracts ?? []).map((run) => [run.id, run]));
      for (const contract of selected) {
        process.stdout.write(`Revisando ${contract.id}... `);
        const run = await runContract(container, config, contract);
        contracts.set(contract.id, run);
        console.log(`${run.status}, ${run.findings.length} achado(s), ${(run.durationMs / 1000).toFixed(1)} s, US$ ${run.costUsd.toFixed(4)}`);
      }
      let questions = previous?.questions ?? [];
      if (!values.contrato && !values['sem-consultas']) {
        questions = [];
        for (const question of gold.consultas) {
          process.stdout.write(`Consultando: ${question.pergunta} `);
          const run = await runQuestion(container, config, question.pergunta);
          questions.push(run);
          console.log(run.grounded ? `→ ${run.citations.join(', ')}` : '→ fora do manual');
        }
      }
      data = { ranAt: new Date().toISOString(), model: config.model, contracts: gold.contratos.flatMap((contract) => contracts.get(contract.id) ?? []), questions };
    } finally {
      await container.close();
    }
    mkdirSync('docs', { recursive: true });
    writeFileSync(DATA, `${JSON.stringify(data, null, 2)}\n`);
  }

  const manual = loadManual(config.manualDir);
  const score = scoreEvaluation(gold, data, new Map(manual.guidelines.map((guideline) => [guideline.code, guideline])), loadSpecialists(config.specialistsDir));
  writeFileSync(REPORT, renderEvaluation(gold, data, score));

  console.log('');
  for (const criterion of score.criteria) console.log(`${criterion.passed ? 'ok  ' : 'FALHA'} ${criterion.id}: ${criterion.measured} (meta ${criterion.target})`);
  console.log(`\nRelatório em ${REPORT}.`);
  return 0;
}

main()
  .then((code) => {
    process.exitCode = code;
  })
  .catch((error: unknown) => {
    console.error(describeModelError(error));
    process.exitCode = 1;
  });
