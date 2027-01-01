/** Servidor do Crivo: API e interface. `npm run dev` */
import { resolve } from 'node:path';
import { buildApp } from '../api/app.js';
import { describeModelError } from '../agents/model.js';
import { SpecialistError } from '../agents/specialists.js';
import { ConfigError, loadConfig, loadEnvFile } from '../config.js';
import { loadManual, ManualError } from '../manual/parser.js';
import { createContainer } from './container.js';

async function main(): Promise<void> {
  loadEnvFile();
  const config = loadConfig();
  const container = await createContainer(config);

  const { app, reviews } = await buildApp({
    store: container.store,
    index: container.index,
    model: container.model,
    metrics: container.metrics,
    specialists: container.specialists,
    loadManual: () => loadManual(config.manualDir),
    price: config.price,
    maxContractChars: config.maxContractChars,
    webDir: resolve('web'),
    logger: config.logLevel === 'silent' ? false : { level: config.logLevel },
  });

  for (const warning of container.warnings) app.log.warn({ warning }, 'manual e especialistas não batem');
  const interrupted = container.store.recoverInterrupted(new Date().toISOString());
  if (interrupted > 0) app.log.warn({ interrupted }, 'revisões interrompidas marcadas como falhas');
  if (process.env.ANTHROPIC_BASE_URL) app.log.warn({ baseUrl: process.env.ANTHROPIC_BASE_URL }, 'ANTHROPIC_BASE_URL está definida: as chamadas ao modelo vão para esse endereço');

  // Índice vazio (primeira execução) ou com outra quantidade de diretrizes: indexa aqui, para não
  // exigir um passo manual. Uma edição que não muda a quantidade não é percebida; nesse caso a
  // busca pode usar o texto antigo até a próxima indexação, mas o que é entregue aos agentes e a
  // severidade dos achados vêm sempre do manual carregado dos arquivos.
  const indexed = await container.index.count();
  if (indexed !== container.manual.guidelines.length) {
    app.log.info({ indexed, manual: container.manual.guidelines.length }, 'índice diferente do manual: indexando (o primeiro uso baixa o modelo de vetores)');
    const report = await container.index.index(container.manual);
    app.log.info({ indexed: report.indexed, removed: report.removed }, 'manual indexado');
  } else {
    // Carrega o modelo de vetores em segundo plano, para a primeira revisão não esperar por ele.
    void container.embeddings.load().catch((error: unknown) => app.log.error({ err: error }, 'falha ao carregar o modelo de vetores'));
  }

  const shutdown = async (signal: string) => {
    app.log.info({ signal }, 'encerrando');
    await app.close();
    await reviews.whenIdle();
    await container.close();
    process.exit(0);
  };
  process.once('SIGINT', () => void shutdown('SIGINT'));
  process.once('SIGTERM', () => void shutdown('SIGTERM'));

  await app.listen({ port: config.port, host: config.host });
}

main().catch((error: unknown) => {
  if (error instanceof ConfigError || error instanceof ManualError || error instanceof SpecialistError) console.error(error.message);
  else console.error(describeModelError(error));
  process.exit(1);
});
