import { fold } from './text.js';
import type { Clause } from './types.js';

/** Identidade de uma cláusula: como o número é escrito, lido e comparado. Puro. */

const UNITS: Record<string, number> = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, setima: 7, oitava: 8, nona: 9 };
const TENS: Record<string, number> = { decima: 10, vigesima: 20, trigesima: 30, quadragesima: 40, quinquagesima: 50 };

export const PREAMBLE = 'preâmbulo';

/** "décima primeira" → 11. Devolve null se as palavras não formam um ordinal. */
function ordinal(tokens: string[]): number | null {
  const [first, second] = tokens;
  if (first === undefined) return null;
  if (first === 'unica') return 1;
  if (first in UNITS) return UNITS[first] ?? null;
  if (first in TENS) return (TENS[first] ?? 0) + (second !== undefined && second in UNITS ? (UNITS[second] ?? 0) : 0);
  return null;
}

/** Número de uma cláusula escrita como "1", "1ª", "12." ou por extenso. */
export function clauseNumber(rest: string): number | null {
  const digits = /^(\d{1,3})\s*[ªºa-z]?(?![\d])/i.exec(rest.trim());
  if (digits) return Number(digits[1]);
  return ordinal(fold(rest).split(/[^a-z]+/).filter(Boolean));
}

/**
 * Forma canônica de uma referência a cláusula, como um especialista pode escrevê-la:
 * "Cláusula 7ª", "7.4" e "cláusula sétima" são todas a cláusula "7".
 */
export function normalizeClauseRef(ref: string): string {
  const folded = fold(ref).trim();
  const paragraph = /^p\s*(\d+)$/.exec(folded);
  if (paragraph) return `P${paragraph[1]}`;
  if (folded.startsWith('preambulo')) return PREAMBLE;
  const rest = folded.replace(/^clausula\s+/, '');
  const number = clauseNumber(rest);
  return number === null ? ref.trim() : String(number);
}

export function findClause(clauses: Clause[], ref: string): Clause | undefined {
  const number = normalizeClauseRef(ref);
  return clauses.find((clause) => clause.number === number);
}
