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
