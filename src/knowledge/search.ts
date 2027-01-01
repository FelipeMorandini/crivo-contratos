import type { GuidelineHit, Manual } from '../domain/types.js';

export interface SearchOptions {
  /** Restringe a busca às diretrizes de uma área. */
  area?: string;
  limit?: number;
}

/** Busca de diretrizes. É a porta que os agentes usam; o Weaviate é uma implementação dela. */
export interface GuidelineSearch {
  search(query: string, options?: SearchOptions): Promise<GuidelineHit[]>;
}

export interface IndexReport {
  indexed: number;
  removed: number;
  byArea: Record<string, number>;
}

export interface GuidelineIndex extends GuidelineSearch {
  /** Grava o manual no índice. Indexar de novo substitui o que mudou e apaga o que saiu. */
  index(manual: Manual): Promise<IndexReport>;
  count(): Promise<number>;
  /** O banco responde e a coleção existe. */
  ready(): Promise<boolean>;
  close(): Promise<void>;
}

export const DEFAULT_LIMIT = 4;

/**
 * Busca cujo resultado é sempre a diretriz como está no manual carregado dos arquivos. O
 * índice serve para achar; o texto, a severidade e a obrigatoriedade vêm do manual. Assim um
 * índice desatualizado não muda a gravidade de um achado, e uma diretriz que saiu do manual
 * não é entregue a ninguém, mesmo que ainda esteja indexada.
 */
export function anchoredToManual(search: GuidelineSearch, manual: Manual): GuidelineSearch {
  const current = new Map(manual.guidelines.map((guideline) => [guideline.code, guideline]));
  return {
    search: async (query, options) =>
      (await search.search(query, options)).flatMap((hit) => {
        const guideline = current.get(hit.guideline.code);
        return guideline ? [{ guideline, score: hit.score }] : [];
      }),
  };
}
