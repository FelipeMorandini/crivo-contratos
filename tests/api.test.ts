import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { describe, it } from 'node:test';
import { buildApp, type AppDeps } from '../src/api/app.js';
import type { ReviewUpdate } from '../src/api/review-service.js';
import type { Manual } from '../src/domain/types.js';
import type { GuidelineIndex, IndexReport } from '../src/knowledge/search.js';
import { ManualError } from '../src/manual/parser.js';
import { Metrics } from '../src/observability/metrics.js';
import { Store } from '../src/storage/store.js';
import { caller, exampleText, finding, manual, MemorySearch, PRICE, ScriptedChatModel, specialists, type Script, type ScriptRequest } from './helpers.js';

class MemoryIndex extends MemorySearch implements GuidelineIndex {
  indexed = manual.guidelines.length;
  reachable = true;
  /** Enquanto definida, toda busca espera por ela: segura a revisão no meio para o teste observar. */
  gate: Promise<void> | undefined;
  override async search(...args: Parameters<MemorySearch['search']>) {
    await this.gate;
    return super.search(...args);
  }
  async index(source: Manual): Promise<IndexReport> {
    this.indexed = source.guidelines.length;
    const byArea: Record<string, number> = {};
    for (const item of source.guidelines) byArea[item.area] = (byArea[item.area] ?? 0) + 1;
    return { indexed: source.guidelines.length, removed: 0, byArea };
  }
  async count(): Promise<number> {
    return this.indexed;
  }
  async ready(): Promise<boolean> {
    return this.reachable;
  }
  async close(): Promise<void> {}
}

const LIABILITY = finding({ clausula: '8', trecho: 'fica limitada ao valor pago pela CONTRATANTE nos 3 (três) meses anteriores ao evento', diretriz: 'CT-01' });
const LATE = finding({ clausula: '4', trecho: 'multa de 10% (dez por cento) e juros de 3% (três por cento) ao mês', diretriz: 'TB-05' });

/** Roteiro padrão: o contratual e o tributário registram um achado cada; consultas respondem com CT-01. */
const defaultScript: Script = (request) => {
  const who = caller(request);
  if (who === 'triagem') return new Error('triagem indisponível');
  if (who === 'resumo') return 'O teto de responsabilidade [CT-01] pede decisão primeiro.';
  if (who === 'roteador') return { json: { especialista: 'contratual' } };
  if (who === 'consulta') return request.turn === 0 ? { calls: [{ name: 'buscar_no_manual', args: { consulta: 'limitação de responsabilidade teto' } }] } : 'O teto mínimo é de doze meses [CT-01].';
  if (who === 'contratual') return request.turn === 0 ? { calls: [LIABILITY] } : 'Registrei o teto.';
  if (who === 'tributaria') return request.turn === 0 ? { calls: [LATE] } : 'Registrei os encargos.';
  return 'Nada a registrar.';
};

async function setup(options: { script?: Script; deps?: Partial<AppDeps>; storePath?: string } = {}) {
  const logs: string[] = [];
  const index = new MemoryIndex();
  const store = new Store(options.storePath ?? ':memory:');
  const metrics = new Metrics();
  let id = 0;
  const { app, reviews } = await buildApp({
    store,
    index,
    model: new ScriptedChatModel(options.script ?? defaultScript),
    metrics,
    specialists,
    loadManual: () => manual,
    price: PRICE,
    maxContractChars: 50_000,
    logger: { level: 'info', stream: { write: (line: string) => void logs.push(line) } },
    newId: () => `id-${(id += 1)}`,
    now: () => new Date('2026-12-31T15:00:00.000Z'),
    ...options.deps,
  });
  const review = async (body: Record<string, unknown> = { name: 'Licença Rota', party: 'contratante', text: exampleText('saas') }) => {
    const response = await app.inject({ method: 'POST', url: '/api/revisoes', payload: body });
    await reviews.whenIdle();
    return response;
  };
  return { app, reviews, store, index, metrics, logs, review };
}

const get = async (app: Awaited<ReturnType<typeof setup>>['app'], url: string) => {
  const response = await app.inject({ method: 'GET', url });
  return { status: response.statusCode, body: response.headers['content-type']?.toString().includes('json') ? response.json() : response.body, headers: response.headers };
};

describe('API: revisões', () => {
  it('RF-004, RF-014: cria a revisão a partir do texto, responde na hora e guarda a parte representada', async () => {
    const { app, review } = await setup();
    const created = await review();
    assert.equal(created.statusCode, 202);
    assert.deepEqual(created.json(), { id: 'id-1' });

    const { body } = await get(app, '/api/revisoes/id-1');
    assert.equal(body.status, 'concluida');
    assert.equal(body.party, 'contratante');
    assert.equal(body.name, 'Licença Rota');
    assert.equal(body.clauses.length, 13);
    assert.deepEqual(body.findings.map((item: { guideline: string; severity: string; decision: string }) => [item.guideline, item.severity, item.decision]), [['CT-01', 'alta', 'pendente'], ['TB-05', 'media', 'pendente']]);
    assert.equal(body.summary, 'A revisão encontrou 2 pontos de atenção em relação ao manual: 1 de severidade alta e 1 de severidade média. O teto de responsabilidade [CT-01] pede decisão primeiro.');
    assert.ok(body.costUsd > 0 && body.modelCalls > 0 && body.usage.outputTokens > 0);

    const list = await get(app, '/api/revisoes');
    assert.deepEqual(list.body.reviews.map((item: { id: string; findings: unknown; pending: number }) => [item.id, item.findings, item.pending]), [['id-1', { alta: 1, media: 1, baixa: 0 }, 2]]);
  });

  it('RF-004: recusa contrato vazio, grande demais ou sem a parte, com mensagem clara e sem criar revisão', async () => {
    const { app, store } = await setup();
    const post = async (payload: Record<string, unknown>) => {
      const response = await app.inject({ method: 'POST', url: '/api/revisoes', payload });
      return [response.statusCode, response.json().error.code, response.json().error.message];
    };
    assert.deepEqual(await post({ party: 'contratante', text: '   ' }), [400, 'contrato_vazio', 'O contrato está vazio.']);
    assert.deepEqual(await post({ party: 'contratante' }), [400, 'contrato_vazio', 'Envie o texto do contrato ou um arquivo.']);
    assert.deepEqual(await post({ party: 'contratante', text: 'a'.repeat(50_001) }), [400, 'contrato_grande', 'O contrato tem 50001 caracteres; o limite é 50000.']);
    assert.deepEqual(await post({ text: 'CLÁUSULA 1' }), [400, 'entrada_invalida', 'Informe a parte que o escritório representa: contratante ou contratada.']);
    assert.deepEqual(store.listReviews(), []);
  });

  it('RF-006: aceita o contrato como arquivo .docx enviado por formulário', async () => {
    const { app, reviews } = await setup();
    const boundary = '----crivo';
    const file = readFileSync('tests/fixtures/contrato.docx');
    const payload = Buffer.concat([
      Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="party"\r\n\r\ncontratada\r\n--${boundary}\r\nContent-Disposition: form-data; name="file"; filename="manutencao.docx"\r\nContent-Type: application/octet-stream\r\n\r\n`),
      file,
      Buffer.from(`\r\n--${boundary}--\r\n`),
    ]);
    const created = await app.inject({ method: 'POST', url: '/api/revisoes', payload, headers: { 'content-type': `multipart/form-data; boundary=${boundary}` } });
    await reviews.whenIdle();
    assert.equal(created.statusCode, 202);
    const { body } = await get(app, `/api/revisoes/${created.json().id}`);
    assert.equal(body.name, 'manutencao.docx');
    assert.equal(body.party, 'contratada');
    assert.equal(body.clauses.length, 15);
    assert.ok(body.text.includes('CLÁUSULA PRIMEIRA – DO OBJETO'));
  });

  it('RF-013: revisão com um especialista que falha termina parcial e diz qual falhou', async () => {
    const { app, review } = await setup({ script: (request) => (caller(request) === 'dados' ? new Error('limite de requisições') : defaultScript(request)) });
    await review();
    const { body } = await get(app, '/api/revisoes/id-1');
    assert.equal(body.status, 'parcial');
    assert.deepEqual(body.failures, [{ specialist: 'dados', message: 'limite de requisições' }]);
    assert.equal(body.findings.length, 2);
  });

  it('RF-015: a decisão sobre um achado é gravada, pode ser alterada e continua lá ao reabrir', async () => {
    const dir = mkdtempSync(join(tmpdir(), 'crivo-'));
    try {
      const first = await setup({ storePath: join(dir, 'crivo.db') });
      await first.review();
      const findingId = (await get(first.app, '/api/revisoes/id-1')).body.findings[0].id;
      const decide = (app: typeof first.app, payload: Record<string, unknown>, target = findingId) => app.inject({ method: 'PATCH', url: `/api/revisoes/id-1/achados/${target}`, payload });

      const accepted = await decide(first.app, { decision: 'aceito', note: 'Cliente exige doze meses.' });
      assert.deepEqual([accepted.statusCode, accepted.json().decision, accepted.json().note], [200, 'aceito', 'Cliente exige doze meses.']);
      assert.equal((await decide(first.app, { decision: 'talvez' })).statusCode, 400);
      assert.equal((await decide(first.app, { decision: 'aceito' }, 'inexistente')).statusCode, 404);
      first.store.close();

      const reopened = await setup({ storePath: join(dir, 'crivo.db') });
      const again = (await get(reopened.app, '/api/revisoes/id-1')).body.findings[0];
      assert.deepEqual([again.decision, again.note], ['aceito', 'Cliente exige doze meses.']);
      const changed = await decide(reopened.app, { decision: 'rejeitado' });
      assert.deepEqual([changed.json().decision, changed.json().note], ['rejeitado', '']);
      reopened.store.close();
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it('RF-016: exporta o relatório em Markdown, sem o achado rejeitado', async () => {
    const { app, review } = await setup();
    await review();
    const findings = (await get(app, '/api/revisoes/id-1')).body.findings;
    await app.inject({ method: 'PATCH', url: `/api/revisoes/id-1/achados/${findings[1].id}`, payload: { decision: 'rejeitado', note: 'Já negociado.' } });

    const report = await get(app, '/api/revisoes/id-1/relatorio.md');
    assert.equal(report.status, 200);
    assert.ok(String(report.headers['content-type']).startsWith('text/markdown'));
    assert.ok(report.body.startsWith('# Revisão de contrato: Licença Rota'));
    assert.ok(report.body.includes('CT-01 · Limitação de responsabilidade'));
    assert.ok(!report.body.includes('TB-05'));
    assert.ok(report.body.includes('não substitui a revisão de um advogado'));
  });

  it('RF-016: relatório de revisão que ainda roda é recusado; revisão inexistente devolve 404', async () => {
    const { app, store } = await setup();
    store.createReview({ id: 'rodando', name: 'x', party: 'contratante', text: 'x', clauses: [], createdAt: '2026-12-31T15:00:00.000Z' });
    assert.equal((await get(app, '/api/revisoes/rodando/relatorio.md')).status, 409);
    for (const path of ['', '/rastro', '/relatorio.md', '/eventos']) assert.equal((await get(app, `/api/revisoes/nao-existe${path}`)).status, 404, path);
  });

  it('RF-017: o andamento é publicado em tempo real, do início da triagem ao estado final', async () => {
    const { app, reviews, index } = await setup();
    let release = () => {};
    index.gate = new Promise((resolve) => (release = resolve));
    const created = await app.inject({ method: 'POST', url: '/api/revisoes', payload: { party: 'contratante', text: exampleText('saas') } });
    assert.equal((await get(app, `/api/revisoes/${created.json().id}`)).body.status, 'em_andamento', 'a criação não espera a revisão terminar');

    // Quem se inscreve com a revisão em curso recebe o que já aconteceu e o que vier.
    const seen: ReviewUpdate[] = [];
    reviews.subscribe(created.json().id, (update) => seen.push(update));
    assert.deepEqual(seen.slice(0, 3), [
      { type: 'etapa', step: 'triagem', status: 'inicio' },
      { type: 'etapa', step: 'triagem', status: 'fim' },
      { type: 'etapa', step: 'especialistas', status: 'inicio' },
    ]);
    assert.ok(!seen.some((update) => update.type === 'fim'));

    const pending = app.inject({ method: 'GET', url: `/api/revisoes/${created.json().id}/eventos` });
    release();
    const stream = await pending;
    await reviews.whenIdle();

    assert.ok(String(stream.headers['content-type']).startsWith('text/event-stream'));
    const updates = stream.body.split('\n\n').filter(Boolean).map((chunk) => JSON.parse(chunk.replace(/^data: /, '')) as ReviewUpdate);
    assert.deepEqual(updates, seen, 'o fluxo HTTP entrega o mesmo que a inscrição direta');
    assert.deepEqual(updates[0], { type: 'etapa', step: 'triagem', status: 'inicio' });
    assert.deepEqual(updates.at(-1), { type: 'fim', status: 'concluida' });
    assert.ok(updates.some((update) => update.type === 'especialista' && update.id === 'contratual' && update.status === 'fim' && update.findings === 1));

    const late = await app.inject({ method: 'GET', url: `/api/revisoes/${created.json().id}/eventos` });
    assert.equal(late.body, 'data: {"type":"fim","status":"concluida"}\n\n', 'quem chega depois recebe só o estado final');
    assert.equal(reviews.subscribe(created.json().id, () => {}), null);
  });

  it('RF-018: o rastro da revisão fica guardado e pode ser consultado depois', async () => {
    const { app, review } = await setup();
    await review();
    const { body } = await get(app, '/api/revisoes/id-1/rastro');
    const kinds = new Set(body.events.map((item: { kind: string }) => item.kind));
    assert.deepEqual([...kinds].sort(), ['conferencia', 'erro', 'etapa', 'ferramenta', 'modelo', 'recuperacao']);
    const model = body.events.find((item: { kind: string; agent: string }) => item.kind === 'modelo' && item.agent === 'contratual');
    assert.deepEqual(model.usage, { inputTokens: 400, outputTokens: 100, cacheReadTokens: 600, cacheWriteTokens: 0 });
    assert.ok(model.costUsd > 0 && model.at);
    const registered = body.events.find((item: { name: string }) => item.name === 'registrar_achado');
    assert.equal(registered.detail.diretriz, 'CT-01');
    const review1 = (await get(app, '/api/revisoes/id-1')).body;
    const total = body.events.filter((item: { kind: string }) => item.kind === 'modelo').reduce((sum: number, item: { costUsd: number }) => sum + item.costUsd, 0);
    assert.ok(Math.abs(total - review1.costUsd) < 1e-12, 'o custo da revisão é a soma das chamadas do rastro');
  });

  it('a revisão interrompida por uma reinicialização é marcada como falha, e não fica "em andamento" para sempre', async () => {
    const { store } = await setup();
    store.createReview({ id: 'orfa', name: 'x', party: 'contratante', text: 'x', clauses: [], createdAt: '2026-12-31T15:00:00.000Z' });
    assert.equal(store.recoverInterrupted('2026-12-31T16:00:00.000Z'), 1);
    assert.deepEqual([store.getReview('orfa')?.status, store.getReview('orfa')?.error], ['falhou', 'A revisão foi interrompida antes de terminar.']);
  });
});

describe('API: manual, especialistas e consultas', () => {
  it('RF-001, RF-002: indexa o manual e devolve a contagem; manual inválido é recusado com a lista de problemas', async () => {
    const { app } = await setup();
    const indexed = await app.inject({ method: 'POST', url: '/api/manual/indexar' });
    assert.deepEqual([indexed.statusCode, indexed.json().indexed], [200, manual.guidelines.length]);
    assert.deepEqual(indexed.json().byArea, { contratual: 10, dados: 7, trabalhista: 6, tributaria: 6 }, 'quantas diretrizes por área (H1)');
    const listed = await get(app, '/api/manual');
    assert.equal(listed.body.documents.length, 4);
    assert.equal(listed.body.indexed, manual.guidelines.length);

    let calls = 0;
    const broken = await setup({
      deps: {
        loadManual: () => {
          calls += 1;
          if (calls === 1) return manual;
          throw new ManualError([{ file: 'dados.md', guideline: 'PD-09', problem: 'falta a linha "- Severidade: alta, média ou baixa"' }]);
        },
      },
    });
    const refused = await broken.app.inject({ method: 'POST', url: '/api/manual/indexar' });
    assert.equal(refused.statusCode, 422);
    assert.deepEqual(refused.json().error.issues, [{ file: 'dados.md', guideline: 'PD-09', problem: 'falta a linha "- Severidade: alta, média ou baixa"' }]);
  });

  it('RF-003: busca diretrizes, com filtro por área', async () => {
    const { app } = await setup();
    const { body } = await get(app, `/api/manual/busca?q=${encodeURIComponent('teto de indenização')}&area=contratual`);
    assert.equal(body.hits[0].guideline.code, 'CT-01');
    assert.ok(body.hits.every((hit: { guideline: { area: string } }) => hit.guideline.area === 'contratual'));
    assert.equal((await get(app, '/api/manual/busca?q=')).status, 400);
  });

  it('RF-021: lista os especialistas carregados dos arquivos, sem expor as instruções', async () => {
    const { app } = await setup();
    const { body } = await get(app, '/api/especialistas');
    assert.deepEqual(body.specialists.map((item: { id: string }) => item.id), ['contratual', 'dados', 'trabalhista', 'tributaria']);
    assert.ok(!('instructions' in body.specialists[0]));
  });

  it('RF-019, RF-020: responde à consulta com as diretrizes citadas e guarda o histórico', async () => {
    const { app } = await setup();
    const answered = await app.inject({ method: 'POST', url: '/api/consultas', payload: { question: 'Qual o teto de responsabilidade?' } });
    assert.equal(answered.statusCode, 200);
    assert.deepEqual([answered.json().grounded, answered.json().specialist, answered.json().citations.map((item: { code: string }) => item.code)], [true, 'contratual', ['CT-01']]);

    const outside = await setup({ script: (request) => (caller(request) === 'consulta' ? 'O escritório cobra R$ 900 por hora.' : defaultScript(request)) });
    const refused = await outside.app.inject({ method: 'POST', url: '/api/consultas', payload: { question: 'Quanto custa a hora de um sócio?' } });
    assert.deepEqual([refused.json().answer, refused.json().grounded], ['O manual do escritório não trata desse assunto.', false]);

    const down = await setup({ script: (request) => (caller(request) === 'consulta' ? new Error('limite de requisições') : defaultScript(request)) });
    const failed = await down.app.inject({ method: 'POST', url: '/api/consultas', payload: { question: 'Qual o teto de responsabilidade?' } });
    assert.deepEqual([failed.statusCode, failed.json().error.code, failed.json().error.message], [502, 'consulta_falhou', 'limite de requisições']);
    const logged = down.logs.map((line) => JSON.parse(line) as Record<string, unknown>).find((entry) => entry.msg === 'consulta falhou');
    assert.ok(logged?.reqId && logged.level === 50, 'a falha fica no log, com o identificador da requisição');
    assert.ok(!down.logs.join('').includes('Qual o teto'), 'sem o texto da pergunta');

    const history = await get(app, '/api/consultas');
    assert.deepEqual(history.body.questions.map((item: { question: string }) => item.question), ['Qual o teto de responsabilidade?']);
    assert.equal((await app.inject({ method: 'POST', url: '/api/consultas', payload: { question: 'oi' } })).statusCode, 400);
  });
});

describe('API: operação', () => {
  it('RF-024: informa se está no ar e se está pronto, com o motivo quando não está', async () => {
    const { app, index } = await setup();
    assert.deepEqual((await get(app, '/health')).body, { status: 'ok' });
    assert.deepEqual(await get(app, '/ready').then((r) => [r.status, r.body]), [200, { ready: true, indexed: manual.guidelines.length, problems: [] }]);

    index.indexed = 0;
    assert.deepEqual(await get(app, '/ready').then((r) => [r.status, r.body.problems]), [503, ['manual não indexado']]);
    index.reachable = false;
    assert.deepEqual(await get(app, '/ready').then((r) => [r.status, r.body.problems]), [503, ['banco vetorial inacessível ou coleção inexistente']]);
  });

  it('RF-022: expõe métricas de requisições, revisões, chamadas e tokens por agente, buscas e achados conferidos', async () => {
    const wrong = finding({ clausula: '8', trecho: 'a CONTRATADA não responde por nada', diretriz: 'CT-01' });
    const { app, review } = await setup({
      script: (request: ScriptRequest) => (caller(request) === 'dados' ? (request.turn === 0 ? { calls: [wrong, { name: 'buscar_no_manual', args: { consulta: 'incidentes' } }] } : 'Pronto.') : defaultScript(request)),
    });
    await review();
    await app.inject({ method: 'POST', url: '/api/consultas', payload: { question: 'Qual o teto de responsabilidade?' } });
    await get(app, '/api/revisoes/id-1');
    const { body, headers } = await get(app, '/metrics');

    assert.ok(String(headers['content-type']).startsWith('text/plain'));
    for (const line of [
      'crivo_reviews_total{status="concluida"} 1',
      // O contratual faz duas chamadas na revisão e duas ao responder a consulta.
      'crivo_llm_calls_total{agent="contratual"} 4',
      'crivo_llm_tokens_total{agent="contratual",type="cache_read"} 2400',
      'crivo_llm_calls_total{agent="tributaria"} 2',
      'crivo_findings_total{specialist="contratual",result="aceito"} 1',
      'crivo_findings_total{specialist="dados",result="reprovado"} 1',
      'crivo_manual_searches_total{origin="agente"} 2',
      'crivo_questions_total{result="respondida"} 1',
      'crivo_http_requests_total{method="GET",route="/api/revisoes/:id",status="200"} 1',
      'crivo_http_requests_total{method="POST",route="/api/revisoes",status="202"} 1',
    ]) {
      assert.ok(body.includes(line), `faltou: ${line}`);
    }
    assert.match(body, /crivo_manual_searches_total\{origin="inicial"\} \d+/);
    assert.match(body, /crivo_llm_cost_usd_total\{agent="triagem"\}|crivo_agent_errors_total\{agent="triagem"\} 1/);
    assert.match(body, /crivo_review_duration_seconds_count 1/);
  });

  it('RF-023: os logs são estruturados, levam o identificador da requisição e da revisão, e nunca o texto do contrato', async () => {
    const { app, logs, review } = await setup({ script: (request) => (caller(request) === 'dados' ? new Error('limite de requisições') : defaultScript(request)) });
    const created = await review();
    await app.inject({ method: 'POST', url: '/api/revisoes', payload: { party: 'contratante', text: '' } });
    const findingId = (await get(app, '/api/revisoes/id-1')).body.findings[0].id;
    await app.inject({ method: 'PATCH', url: `/api/revisoes/id-1/achados/${findingId}`, payload: { decision: 'aceito', note: 'Nota com dado do cliente Horizonte.' } });

    const entries = logs.map((line) => JSON.parse(line) as Record<string, unknown>);
    assert.ok(entries.length >= 6);
    const started = entries.find((entry) => entry.msg === 'revisão iniciada');
    assert.deepEqual([started?.reviewId, started?.clauses, started?.party], ['id-1', 13, 'contratante']);
    const finished = entries.find((entry) => entry.msg === 'revisão encerrada');
    assert.deepEqual([finished?.reviewId, finished?.status, finished?.findings, finished?.failures], ['id-1', 'parcial', 2, ['dados']]);
    assert.ok(typeof finished?.costUsd === 'number' && typeof finished.durationMs === 'number');
    assert.ok(entries.some((entry) => entry.msg === 'achado decidido' && entry.reviewId === 'id-1' && entry.decision === 'aceito'));
    assert.ok(started?.reqId && started.reqId === finished?.reqId && started.reqId === created.headers['x-request-id'], 'os logs da revisão levam o identificador da requisição que a criou');

    const requestLogs = entries.filter((entry) => entry.reqId);
    assert.ok(requestLogs.length >= 6, 'toda requisição é registrada com identificador');
    assert.equal(created.headers['x-request-id'], requestLogs[0]?.reqId, 'o identificador volta no cabeçalho da resposta');

    const everything = logs.join('\n');
    for (const secret of ['Horizonte', 'Nuvem Sistemas', 'melhores esforços', 'fica limitada ao valor pago', 'R$ 18.000', 'Nota com dado do cliente']) {
      assert.ok(!everything.includes(secret), `texto de contrato no log: ${secret}`);
    }
  });
});
