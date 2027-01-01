import { fold } from '../domain/text.js';
import type { Clause } from '../domain/types.js';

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
function clauseNumber(rest: string): number | null {
  const digits = /^(\d{1,3})\s*[ªºa-z]?(?![\d])/i.exec(rest.trim());
  if (digits) return Number(digits[1]);
  return ordinal(fold(rest).split(/[^a-z]+/).filter(Boolean));
}

/** Tira a marcação de Markdown que às vezes envolve o título: "## ...", "**...**". */
function undecorate(line: string): string {
  return line
    .trim()
    .replace(/^#{1,6}\s*/, '')
    .replace(/^\*\*(.+?)\*\*$/, '$1')
    .replace(/^\*\*/, '')
    .trim();
}

/** "CLÁUSULA PRIMEIRA – DO OBJETO", "Cláusula 2ª" */
function worded(line: string): number | null {
  const match = /^cl[aá]usula\s+(.+)$/i.exec(undecorate(line));
  return match ? clauseNumber(match[1] ?? '') : null;
}

/** "1. OBJETO", "2 - PREÇO", "3) Prazo". Um subitem como "1.1." não é início de cláusula. */
function numbered(line: string): number | null {
  const clean = undecorate(line);
  if (/^\d+\.\d/.test(clean)) return null;
  const match = /^(\d{1,3})\s*[.)\u2013\u2014:-]\s*\S/.exec(clean);
  return match ? Number(match[1]) : null;
}

interface Start {
  line: number;
  number: number;
}

function findStarts(lines: string[]): Start[] {
  const byWord = lines.flatMap((line, index) => {
    const number = worded(line);
    return number === null ? [] : [{ line: index, number }];
  });
  // Se o contrato usa "CLÁUSULA", só isso abre cláusula: listas numeradas dentro dela ficam no texto.
  if (byWord.length > 0) return byWord;

  // Sem "CLÁUSULA", vale a sequência 1, 2, 3...: um número fora dela é lista, valor ou prazo.
  const starts: Start[] = [];
  let expected = 1;
  lines.forEach((line, index) => {
    if (numbered(line) === expected) {
      starts.push({ line: index, number: expected });
      expected += 1;
    }
  });
  return starts.length >= 2 ? starts : [];
}

/**
 * Divide o contrato em cláusulas de primeiro nível, preservando o texto literal.
 * O que vem antes da primeira cláusula vira o "preâmbulo". Sem cláusulas numeradas, cada
 * parágrafo vira uma cláusula P1, P2...
 */
export function segmentContract(text: string): Clause[] {
  const lines = text.split(/\r?\n/);
  const starts = findStarts(lines);

  if (starts.length === 0) {
    return text
      .split(/\r?\n\s*\r?\n/)
      .map((paragraph) => paragraph.trim())
      .filter(Boolean)
      .map((paragraph, index) => ({ number: `P${index + 1}`, heading: firstLine(paragraph), text: paragraph }));
  }

  const clauses: Clause[] = [];
  const preamble = lines.slice(0, starts[0]?.line ?? 0).join('\n').trim();
  if (preamble) clauses.push({ number: PREAMBLE, heading: 'Preâmbulo', text: preamble });
  starts.forEach((start, position) => {
    const end = starts[position + 1]?.line ?? lines.length;
    clauses.push({
      number: String(start.number),
      heading: undecorate(lines[start.line] ?? ''),
      text: lines.slice(start.line, end).join('\n').trim(),
    });
  });
  return clauses;
}

function firstLine(text: string): string {
  const line = text.split('\n')[0] ?? '';
  return line.length > 80 ? `${line.slice(0, 77)}...` : line;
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
