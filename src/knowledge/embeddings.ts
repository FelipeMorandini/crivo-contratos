import { Embeddings } from '@langchain/core/embeddings';

type Extractor = (texts: string[], options: { pooling: 'mean'; normalize: boolean }) => Promise<{ tolist(): number[][] }>;

export interface LocalEmbeddingsOptions {
  model: string;
  cacheDir: string;
}

const BATCH = 16;

/**
 * Vetores calculados no próprio processo, com um modelo E5 multilíngue.
 * O texto do manual e das cláusulas não sai da máquina para virar vetor.
 *
 * Os modelos E5 foram treinados com prefixos: "query: " no que se procura e "passage: " no
 * que é guardado. Sem eles a qualidade da busca cai, por isso os dois métodos diferem.
 */
export class LocalEmbeddings extends Embeddings {
  private extractor: Promise<Extractor> | undefined;

  constructor(private readonly options: LocalEmbeddingsOptions) {
    super({});
  }

  /** Carrega o modelo. Na primeira vez, baixa cerca de 144 MB para a pasta de cache. */
  load(): Promise<Extractor> {
    this.extractor ??= (async () => {
      const { env, pipeline } = await import('@huggingface/transformers');
      env.cacheDir = this.options.cacheDir;
      // dtype q8: a versão quantizada tem um terço do tamanho da original.
      return (await pipeline('feature-extraction', this.options.model, { dtype: 'q8' })) as unknown as Extractor;
    })();
    // Se o carregamento falhar, a próxima chamada tenta de novo em vez de repetir o erro guardado.
    this.extractor.catch(() => {
      this.extractor = undefined;
    });
    return this.extractor;
  }

  private async run(texts: string[]): Promise<number[][]> {
    const extractor = await this.load();
    const vectors: number[][] = [];
    for (let start = 0; start < texts.length; start += BATCH) {
      const output = await extractor(texts.slice(start, start + BATCH), { pooling: 'mean', normalize: true });
      vectors.push(...output.tolist());
    }
    return vectors;
  }

  embedDocuments(texts: string[]): Promise<number[][]> {
    return this.run(texts.map((text) => `passage: ${text}`));
  }

  async embedQuery(text: string): Promise<number[]> {
    const [vector] = await this.run([`query: ${text}`]);
    if (!vector) throw new Error('o modelo de vetores não devolveu resultado');
    return vector;
  }
}
