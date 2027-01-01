import { PREAMBLE, parseClauseNumber } from '../domain/clauses.js';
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

/**
 * "CLÁUSULA PRIMEIRA – DO OBJETO", "Cláusula 2ª", "CLÁUSULA TERCEIRA DO PREÇO".
 * Depois do número só pode vir o fim da linha, um separador ou um título em maiúsculas: uma
 * frase como "Cláusula 8 deste contrato" é texto corrido, não o início de uma cláusula.
 */
function worded(line: string): number | null {
  const clean = undecorate(line).normalize('NFC');
  const opening = /^cl[aá]usula\s+/i.exec(clean);
  if (!opening) return null;
  const rest = clean.slice(opening[0].length);
  const parsed = parseClauseNumber(rest);
  if (!parsed) return null;
  const tail = rest.slice(parsed.length).trim();
  const isHeading = tail === '' || /^[.:\u2013\u2014-]/.test(tail) || !/\p{Ll}/u.test(tail);
  return isHeading ? parsed.number : null;
}

/** "1. OBJETO", "2 - PREÇO", "3) Prazo". Um subitem como "1.1." não é início de cláusula. */
function numbered(line: string): number | null {
  const clean = undecorate(line);
  if (/^\d+\.\d/.test(clean)) return null;
  const match = /^(\d{1,3})\s*[.)\u2013\u2014:-]\s*\S/.exec(clean);
  return match ? Number(match[1]) : null;
}

/** Quantos números a sequência pode pular sem deixar de ser a numeração das cláusulas. */
const MAX_GAP = 2;

interface Start {
  line: number;
  number: number;
}

function findStarts(lines: string[]): Start[] {
  // Se o contrato usa "CLÁUSULA", só isso abre cláusula: listas numeradas dentro dela ficam no texto.
  // O número precisa crescer: uma linha que repete um número já visto é remissão, não cláusula nova.
  const byWord: Start[] = [];
  lines.forEach((line, index) => {
    const number = worded(line);
    if (number !== null && number > (byWord.at(-1)?.number ?? 0)) byWord.push({ line: index, number });
  });
  if (byWord.length > 0) return byWord;

  // Sem "CLÁUSULA", vale a sequência 1, 2, 3..., tolerando o salto de uma cláusula retirada na
  // negociação. Um número mais distante do esperado é lista, valor ou prazo.
  const starts: Start[] = [];
  let expected = 1;
  lines.forEach((line, index) => {
    const number = numbered(line);
    if (number !== null && number >= expected && number <= expected + MAX_GAP) {
      starts.push({ line: index, number });
      expected = number + 1;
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
