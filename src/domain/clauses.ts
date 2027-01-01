import { fold } from './text.js';
import type { Clause } from './types.js';

/** Identidade de uma cláusula: como o número é escrito, lido e comparado. Puro. */

const UNITS: Record<string, number> = { primeira: 1, segunda: 2, terceira: 3, quarta: 4, quinta: 5, sexta: 6, setima: 7, oitava: 8, nona: 9 };
const TENS: Record<string, number> = { decima: 10, vigesima: 20, trigesima: 30, quadragesima: 40, quinquagesima: 50 };
const ORDINAL = new RegExp(`^(unica|${[...Object.keys(UNITS), ...Object.keys(TENS)].join('|')})(?:\\s+(${Object.keys(UNITS).join('|')}))?(?![a-z])`);

export const PREAMBLE = 'preâmbulo';

/**
 * O número no começo de um texto, escrito como "1", "1ª", "12." ou por extenso ("décima
 * primeira"), e quantos caracteres ele ocupa. Devolve null se o texto não começa por um número.
 */
export function parseClauseNumber(text: string): { number: number; length: number } | null {
  // NFC para que o texto sem acentos tenha o mesmo comprimento do original.
  const rest = text.normalize('NFC');
  const digits = /^(\d{1,3})(?!\d)\s*[ªº]?/.exec(rest);
  if (digits) return { number: Number(digits[1]), length: digits[0].length };
  const words = ORDINAL.exec(fold(rest));
  if (!words) return null;
  const [matched, first = '', second] = words;
  if (first === 'unica') return { number: 1, length: matched.length };
  const value = first in TENS ? (TENS[first] ?? 0) + (second ? (UNITS[second] ?? 0) : 0) : (UNITS[first] ?? 0);
  // "primeira segunda" não é um ordinal composto: a segunda palavra só soma depois de uma dezena.
  const length = first in TENS ? matched.length : first.length;
  return { number: value, length };
}

/** Número de uma cláusula escrita como "1", "1ª", "12." ou por extenso. */
export function clauseNumber(rest: string): number | null {
  return parseClauseNumber(rest.trim())?.number ?? null;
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
