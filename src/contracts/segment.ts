import { PREAMBLE, clauseNumber } from '../domain/clauses.js';
import type { Clause } from '../domain/types.js';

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
