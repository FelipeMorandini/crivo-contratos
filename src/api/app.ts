import { randomUUID } from 'node:crypto';
import multipart from '@fastify/multipart';
import fastifyStatic from '@fastify/static';
import Fastify, { type FastifyInstance, type FastifyServerOptions } from 'fastify';
import * as z from 'zod';
import type { ChatModel } from '../agents/model.js';
import { describeModelError } from '../agents/model.js';
import { ContractError, readContractText, type ContractInput } from '../contracts/intake.js';
import { DECISIONS, PARTIES, type Manual, type Specialist } from '../domain/types.js';
import type { GuidelineIndex } from '../knowledge/search.js';
import { ManualError } from '../manual/parser.js';
import type { Metrics } from '../observability/metrics.js';
import type { Price } from '../observability/trace.js';
import { renderReport } from '../review/report.js';
import type { Store } from '../storage/store.js';
import { ReviewService } from './review-service.js';

export interface AppDeps {
  store: Store;
  index: GuidelineIndex;
  model: ChatModel;
  metrics: Metrics;
  specialists: Specialist[];
  /** Lê o manual dos arquivos. Chamado ao iniciar e a cada indexação. */
  loadManual: () => Manual;
  price: Price;
  maxContractChars: number;
  /** Pasta da interface. Sem ela, só a API é servida. */
  webDir?: string;
  logger?: FastifyServerOptions['logger'];
  newId?: () => string;
  now?: () => Date;
}

const MAX_UPLOAD_BYTES = 15 * 1024 * 1024;

const reviewBody = z.object({
  name: z.string().trim().max(200).optional(),
  party: z.enum(PARTIES, { error: 'Informe a parte que o escritório representa: contratante ou contratada.' }),
  text: z.string().optional(),
});
const decisionBody = z.object({ decision: z.enum(DECISIONS), note: z.string().trim().max(2000).default('') });
const questionBody = z.object({ question: z.string().trim().min(5, 'Escreva a pergunta.').max(1000) });
const searchQuery = z.object({ q: z.string().trim().min(1, 'Informe o que procurar.'), area: z.string().trim().optional() });

class HttpError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues?: unknown,
  ) {
    super(message);
  }
}

const notFound = (what: string) => new HttpError(404, 'nao_encontrado', `${what} não encontrada.`);

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success) throw new HttpError(400, 'entrada_invalida', result.error.issues.map((issue) => issue.message).join(' '));
  return result.data;
}

export interface CrivoApp {
  app: FastifyInstance;
  reviews: ReviewService;
}

/** Monta a aplicação HTTP. Não abre porta: quem chama decide (servidor ou teste por injeção). */
export async function buildApp(deps: AppDeps): Promise<CrivoApp> {
  const newId = deps.newId ?? randomUUID;
  const now = deps.now ?? (() => new Date());
  let manual = deps.loadManual();

  const app = Fastify({ logger: deps.logger ?? false, genReqId: () => randomUUID(), requestIdHeader: 'x-request-id', bodyLimit: MAX_UPLOAD_BYTES });
  await app.register(multipart, { limits: { fileSize: MAX_UPLOAD_BYTES, files: 1 } });

  const reviews = new ReviewService(
    { store: deps.store, search: deps.index, model: deps.model, metrics: deps.metrics, specialists: deps.specialists, manual: () => manual, price: deps.price, newId, now },
    app.log,
  );

  app.addHook('onRequest', async (request, reply) => {
    reply.header('x-request-id', request.id);
  });
  app.addHook('onResponse', async (request, reply) => {
    // O rótulo é o padrão da rota ("/api/revisoes/:id"), não a URL, para não criar uma série por revisão.
    deps.metrics.httpRequest(request.method, request.routeOptions.url ?? 'desconhecida', reply.statusCode, reply.elapsedTime / 1000);
  });

  app.setErrorHandler((error, request, reply) => {
    if (error instanceof HttpError) return reply.status(error.status).send({ error: { code: error.code, message: error.message, ...(error.issues ? { issues: error.issues } : {}) } });
    if (error instanceof ContractError) return reply.status(400).send({ error: { code: `contrato_${error.code}`, message: error.message } });
    if (error instanceof ManualError) return reply.status(422).send({ error: { code: 'manual_invalido', message: 'O manual tem problemas de formato.', issues: error.issues } });
    const status = (error as { statusCode?: number }).statusCode;
    if (status && status >= 400 && status < 500) return reply.status(status).send({ error: { code: 'requisicao_invalida', message: (error as Error).message } });
    request.log.error({ err: error }, 'erro não tratado');
    return reply.status(500).send({ error: { code: 'erro_interno', message: 'Erro interno. Veja o log do servidor com o identificador da requisição.' } });
  });

  // ---- operação (RF-022, RF-024)

  app.get('/health', async () => ({ status: 'ok' }));

  app.get('/ready', async (_request, reply) => {
    const reachable = await deps.index.ready();
    const indexed = reachable ? await deps.index.count() : 0;
    const problems = [reachable ? '' : 'banco vetorial inacessível ou coleção inexistente', reachable && indexed === 0 ? 'manual não indexado' : ''].filter(Boolean);
    return reply.status(problems.length === 0 ? 200 : 503).send({ ready: problems.length === 0, indexed, problems });
  });

  app.get('/metrics', async (_request, reply) => reply.type(deps.metrics.registry.contentType).send(await deps.metrics.render()));

  // ---- manual e especialistas

  app.get('/api/manual', async () => ({ documents: manual.documents, indexed: await deps.index.count().catch(() => 0) }));

  app.post('/api/manual/indexar', async (request) => {
    manual = deps.loadManual();
    const report = await deps.index.index(manual);
    request.log.info({ indexed: report.indexed, removed: report.removed }, 'manual indexado');
    return report;
  });

  app.get('/api/manual/busca', async (request) => {
    const { q, area } = parse(searchQuery, request.query);
    deps.metrics.searchFromApi();
    return { hits: await deps.index.search(q, { ...(area ? { area } : {}), limit: 5 }) };
  });

  app.get('/api/especialistas', async () => ({ specialists: deps.specialists.map(({ id, name, area, description }) => ({ id, name, area, description })) }));

  // ---- revisões

  app.post('/api/revisoes', async (request, reply) => {
    const fields: Record<string, string> = {};
    const input: ContractInput = {};
    if (request.isMultipart()) {
      for await (const part of request.parts()) {
        if (part.type === 'file') input.file = { name: part.filename, data: new Uint8Array(await part.toBuffer()) };
        else fields[part.fieldname] = String(part.value);
      }
    } else {
      Object.assign(fields, request.body);
    }
    const body = parse(reviewBody, fields);
    if (!input.file && body.text !== undefined) input.text = body.text;
    const text = await readContractText(input, { maxChars: deps.maxContractChars });
    const name = body.name || input.file?.name || 'Contrato sem nome';
    const id = reviews.start({ name, party: body.party, text }, request.log);
    return reply.status(202).send({ id });
  });

  app.get('/api/revisoes', async () => ({ reviews: deps.store.listReviews() }));

  app.get<{ Params: { id: string } }>('/api/revisoes/:id', async (request) => {
    const review = deps.store.getReview(request.params.id);
    if (!review) throw notFound('Revisão');
    return review;
  });

  app.get<{ Params: { id: string } }>('/api/revisoes/:id/eventos', (request, reply) => {
    const review = deps.store.getReview(request.params.id);
    if (!review) throw notFound('Revisão');
    reply.hijack();
    reply.raw.writeHead(200, { 'content-type': 'text/event-stream; charset=utf-8', 'cache-control': 'no-cache', connection: 'keep-alive', 'x-request-id': request.id });
    const send = (update: unknown) => reply.raw.write(`data: ${JSON.stringify(update)}\n\n`);
    const unsubscribe = reviews.subscribe(review.id, (update) => {
      send(update);
      if (update.type === 'fim') reply.raw.end();
    });
    // A revisão já tinha terminado: só há o estado final a informar.
    if (!unsubscribe) {
      send({ type: 'fim', status: review.status });
      reply.raw.end();
      return;
    }
    request.raw.on('close', unsubscribe);
  });

  app.get<{ Params: { id: string } }>('/api/revisoes/:id/rastro', async (request) => {
    if (!deps.store.getReview(request.params.id)) throw notFound('Revisão');
    return { events: deps.store.getTrace(request.params.id) };
  });

  app.patch<{ Params: { id: string; findingId: string } }>('/api/revisoes/:id/achados/:findingId', async (request) => {
    const body = parse(decisionBody, request.body);
    const finding = deps.store.decide(request.params.id, request.params.findingId, body.decision, body.note, now().toISOString());
    if (!finding) throw notFound('Achado');
    request.log.info({ reviewId: request.params.id, findingId: finding.id, decision: finding.decision }, 'achado decidido');
    return finding;
  });

  app.get<{ Params: { id: string } }>('/api/revisoes/:id/relatorio.md', async (request, reply) => {
    const review = deps.store.getReview(request.params.id);
    if (!review) throw notFound('Revisão');
    if (review.status === 'em_andamento') throw new HttpError(409, 'em_andamento', 'A revisão ainda não terminou.');
    return reply.type('text/markdown; charset=utf-8').send(renderReport(review));
  });

  // ---- consultas ao manual

  app.post('/api/consultas', async (request) => {
    const { question } = parse(questionBody, request.body);
    try {
      return await reviews.ask(question, request.log);
    } catch (error) {
      // A causa mais comum é o modelo ou a busca fora do ar, mas pode ser outra: o log guarda qual foi.
      const message = describeModelError(error);
      request.log.error({ error: message }, 'consulta falhou');
      throw new HttpError(502, 'consulta_falhou', message);
    }
  });

  app.get('/api/consultas', async () => ({ questions: deps.store.listQuestions() }));

  if (deps.webDir) await app.register(fastifyStatic, { root: deps.webDir });

  return { app, reviews };
}
