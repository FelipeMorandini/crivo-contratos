import { join } from 'node:path';
import { createChatModel, type ChatModel } from '../agents/model.js';
import { loadSpecialists, unmatchedAreas } from '../agents/specialists.js';
import type { Config } from '../config.js';
import type { Manual, Specialist } from '../domain/types.js';
import { LocalEmbeddings } from '../knowledge/embeddings.js';
import { WeaviateGuidelineIndex } from '../knowledge/weaviate-index.js';
import { loadManual } from '../manual/parser.js';
import { Metrics } from '../observability/metrics.js';
import { Store } from '../storage/store.js';

export interface Container {
  manual: Manual;
  specialists: Specialist[];
  embeddings: LocalEmbeddings;
  index: WeaviateGuidelineIndex;
  model: ChatModel;
  store: Store;
  metrics: Metrics;
  /** Avisos que não impedem o uso: área sem especialista, especialista sem diretriz. */
  warnings: string[];
  close(): Promise<void>;
}

/** Monta as peças reais da aplicação a partir da configuração. Usado pelo servidor e pela avaliação. */
export async function createContainer(config: Config, options: { storePath?: string } = {}): Promise<Container> {
  const manual = loadManual(config.manualDir);
  const specialists = loadSpecialists(config.specialistsDir);
  const embeddings = new LocalEmbeddings({ model: config.embeddingModel, cacheDir: config.modelCacheDir });
  const index = await WeaviateGuidelineIndex.connect(config.weaviate, embeddings).catch((error: unknown) => {
    throw new Error(`Não foi possível conectar ao Weaviate em ${config.weaviate.host}:${config.weaviate.httpPort}. Ele está no ar? (docker compose up -d)\n${error instanceof Error ? error.message : String(error)}`);
  });
  const store = new Store(options.storePath ?? join(config.dataDir, 'crivo.db'));
  return {
    manual,
    specialists,
    embeddings,
    index,
    model: createChatModel(config),
    store,
    metrics: new Metrics(),
    warnings: unmatchedAreas(manual, specialists),
    close: async () => {
      store.close();
      await index.close();
    },
  };
}
