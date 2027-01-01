import type { EmbeddingsInterface } from '@langchain/core/embeddings';
import { WeaviateStore } from '@langchain/weaviate';
import weaviate, { configure, dataType, generateUuid5, tokenization, type WeaviateClient } from 'weaviate-client';
import { SEVERITIES, type Guideline, type GuidelineHit, type Manual, type Severity } from '../domain/types.js';
import { DEFAULT_LIMIT, type GuidelineIndex, type IndexReport, type SearchOptions } from './search.js';

export interface WeaviateOptions {
  host: string;
  httpPort: number;
  grpcPort: number;
  collection: string;
}

/** Peso igual para a parte vetorial e a de palavra-chave. */
const ALPHA = 0.5;
/** Na parte de palavra-chave, o título vale o dobro do texto. O código permite achar "CT-02" direto. */
const KEYWORD_PROPERTIES = ['titulo^2', 'texto', 'codigo'];
const PROPERTIES = ['codigo', 'area', 'titulo', 'severidade', 'obrigatoria', 'documento', 'versao'];

/** O texto que vira vetor: título e corpo juntos, para a busca por significado enxergar os dois. */
export function embeddingText(guideline: Pick<Guideline, 'title' | 'text'>): string {
  return `${guideline.title}. ${guideline.text}`;
}

/**
 * Índice de diretrizes no Weaviate. A busca usa o WeaviateStore do LangChain (híbrida: vetor
 * e palavra-chave). A escrita usa o cliente direto, porque exige UUID determinístico por
 * código e a remoção do que saiu do manual.
 */
export class WeaviateGuidelineIndex implements GuidelineIndex {
  private constructor(
    private readonly client: WeaviateClient,
    private readonly embeddings: EmbeddingsInterface,
    private readonly collection: string,
  ) {}

  static async connect(options: WeaviateOptions, embeddings: EmbeddingsInterface): Promise<WeaviateGuidelineIndex> {
    const client = await weaviate.connectToLocal({ host: options.host, port: options.httpPort, grpcPort: options.grpcPort });
    return new WeaviateGuidelineIndex(client, embeddings, options.collection);
  }

  private async ensureCollection(): Promise<void> {
    if (await this.client.collections.exists(this.collection)) return;
    await this.client.collections.create({
      name: this.collection,
      description: 'Diretrizes do manual do escritório',
      // Os vetores vêm da aplicação; o Weaviate não chama nenhum serviço para calculá-los.
      vectorizers: configure.vectors.selfProvided(),
      properties: [
        { name: 'texto', dataType: dataType.TEXT, tokenization: tokenization.WORD },
        { name: 'titulo', dataType: dataType.TEXT, tokenization: tokenization.WORD },
        { name: 'codigo', dataType: dataType.TEXT, tokenization: tokenization.FIELD },
        { name: 'area', dataType: dataType.TEXT, tokenization: tokenization.FIELD },
        { name: 'severidade', dataType: dataType.TEXT, tokenization: tokenization.FIELD },
        { name: 'documento', dataType: dataType.TEXT, tokenization: tokenization.WORD, indexSearchable: false },
        { name: 'obrigatoria', dataType: dataType.BOOLEAN },
        { name: 'versao', dataType: dataType.INT },
      ],
    });
  }

  /** O mesmo código gera sempre o mesmo UUID: regravar uma diretriz substitui a anterior. */
  private uuid(code: string): string {
    return generateUuid5(code, this.collection);
  }

  async index(manual: Manual): Promise<IndexReport> {
    await this.ensureCollection();
    const collection = this.client.collections.use(this.collection);
    const vectors = await this.embeddings.embedDocuments(manual.guidelines.map(embeddingText));

    const current = new Set<string>();
    const objects = manual.guidelines.map((guideline, position) => {
      const id = this.uuid(guideline.code);
      current.add(id);
      return {
        id,
        vectors: vectors[position] ?? [],
        properties: {
          texto: guideline.text,
          titulo: guideline.title,
          codigo: guideline.code,
          area: guideline.area,
          severidade: guideline.severity,
          documento: guideline.document,
          obrigatoria: guideline.mandatory,
          versao: guideline.version,
        },
      };
    });
    if (objects.length > 0) {
      const result = await collection.data.insertMany(objects);
      if (result.hasErrors) {
        const first = Object.values(result.errors)[0];
        throw new Error(`o Weaviate recusou ${Object.keys(result.errors).length} diretriz(es): ${first?.message ?? 'erro desconhecido'}`);
      }
    }

    const stale: string[] = [];
    for await (const object of collection.iterator({ returnProperties: [] })) {
      if (!current.has(object.uuid)) stale.push(object.uuid);
    }
    if (stale.length > 0) await collection.data.deleteMany(collection.filter.byId().containsAny(stale));

    const byArea: Record<string, number> = {};
    for (const guideline of manual.guidelines) byArea[guideline.area] = (byArea[guideline.area] ?? 0) + 1;
    return { indexed: objects.length, removed: stale.length, byArea };
  }

  async search(query: string, options: SearchOptions = {}): Promise<GuidelineHit[]> {
    if (!query.trim()) return [];
    const store = new WeaviateStore(this.embeddings, { client: this.client, indexName: this.collection, textKey: 'texto', metadataKeys: PROPERTIES });
    const collection = this.client.collections.use(this.collection);
    const documents = await store.hybridSearch(query, {
      limit: options.limit ?? DEFAULT_LIMIT,
      alpha: ALPHA,
      queryProperties: KEYWORD_PROPERTIES,
      ...(options.area ? { filter: collection.filter.byProperty('area').equal(options.area) } : {}),
    });
    return documents.map((document) => ({ guideline: toGuideline(document.pageContent, document.metadata), score: Number(document.metadata.score ?? 0) }));
  }

  async count(): Promise<number> {
    if (!(await this.client.collections.exists(this.collection))) return 0;
    const result = await this.client.collections.use(this.collection).aggregate.overAll();
    return result.totalCount;
  }

  async ready(): Promise<boolean> {
    try {
      return (await this.client.isReady()) && (await this.client.collections.exists(this.collection));
    } catch {
      return false;
    }
  }

  /** Apaga a coleção inteira. Usado pelos testes de integração. */
  async drop(): Promise<void> {
    if (await this.client.collections.exists(this.collection)) await this.client.collections.delete(this.collection);
  }

  async close(): Promise<void> {
    await this.client.close();
  }
}

/** O que volta do banco é dado externo: um valor fora do esperado vira o mais conservador. */
function toGuideline(text: string, metadata: Record<string, unknown>): Guideline {
  const severity = SEVERITIES.includes(metadata.severidade as Severity) ? (metadata.severidade as Severity) : 'alta';
  return {
    code: String(metadata.codigo ?? ''),
    area: String(metadata.area ?? ''),
    title: String(metadata.titulo ?? ''),
    text,
    severity,
    mandatory: metadata.obrigatoria === true,
    document: String(metadata.documento ?? ''),
    version: Number(metadata.versao ?? 1),
  };
}
