import { findClause } from '../domain/clauses.js';
import { foreignCodes } from '../domain/citations.js';
import { canonical, fold } from '../domain/text.js';
import type { Clause, Guideline, ProposedFinding } from '../domain/types.js';

export type Verdict = { ok: true; finding: ProposedFinding } | { ok: false; reason: string };

/** Abaixo disso um trecho casa com o contrato por acaso e não localiza o problema. */
const MIN_EXCERPT = 12;
/** Uma omissão mais curta que isso só serve para esconder uma palavra, como "não". */
const MIN_GAP = 20;
/** Marcas de omissão que o especialista pode usar dentro de um trecho. */
const ELLIPSIS = /\s*(?:\[\s*(?:\.\.\.|…)\s*\]|\(\s*(?:\.\.\.|…)\s*\)|\.\.\.|…)\s*/;
const WRAPPING_QUOTES = /^["']+|["']+$/g;
const WORD_CHAR = /[\p{L}\p{N}]/u;
const NEGATIONS = new Set(['nao', 'nem', 'nunca', 'jamais']);

/** As partes de um trecho, entre as marcas de omissão, na forma canônica. */
function fragments(excerpt: string): string[] {
  return canonical(excerpt)
    .replace(WRAPPING_QUOTES, '')
    .split(ELLIPSIS)
    .map((part) => part.trim())
    .filter(Boolean);
}

const isWordChar = (char: string | undefined): boolean => char !== undefined && WORD_CHAR.test(char);

/**
 * Onde a parte aparece no texto, a partir de uma posição, em palavras inteiras. "limitada" não
 * casa dentro de "ilimitada": um pedaço de palavra pode dizer o contrário do contrato.
 */
function indexOfWhole(text: string, part: string, from: number): number {
  for (let at = text.indexOf(part, from); at !== -1; at = text.indexOf(part, at + 1)) {
    const cutsWordBefore = isWordChar(text[at - 1]) && isWordChar(part[0]);
    const cutsWordAfter = isWordChar(text[at + part.length]) && isWordChar(part.at(-1));
    if (!cutsWordBefore && !cutsWordAfter) return at;
  }
  return -1;
}

interface Span {
  start: number;
  end: number;
}

/** A posição de cada parte no texto, na ordem. Null se alguma não existe. */
function locate(text: string, parts: string[]): Span[] | null {
  const spans: Span[] = [];
  let from = 0;
  for (const part of parts) {
    // O ponto final é tolerado: o especialista às vezes fecha a citação com um que o contrato não tem ali.
    const candidates = part.endsWith('.') ? [part, part.slice(0, -1)] : [part];
    const found = candidates.map((candidate) => ({ candidate, at: indexOfWhole(text, candidate, from) })).find((item) => item.at !== -1);
    if (!found) return null;
    spans.push({ start: found.at, end: found.at + found.candidate.length });
    from = found.at + found.candidate.length;
  }
  return spans;
}

/** Problemas de um trecho que existe no contrato, mas foi recortado de um jeito que muda o sentido. */
function misleadingCut(text: string, spans: Span[]): string | null {
  for (let index = 1; index < spans.length; index += 1) {
    const gap = (spans[index]?.start ?? 0) - (spans[index - 1]?.end ?? 0);
    if (gap < MIN_GAP) return `a omissão com [...] pulou só ${gap} caracteres do contrato. Copie esse pedaço inteiro em vez de omitir.`;
  }
  const before = text.slice(0, spans[0]?.start ?? 0).trimEnd().split(/\s+/).at(-1) ?? '';
  if (NEGATIONS.has(fold(before).replace(/[^a-z]/g, ''))) return `o trecho começa logo depois de "${before}", o que muda o sentido. Inclua essa palavra no trecho.`;
  return null;
}

/**
 * Confere um achado proposto por um especialista. É a única porta para um achado existir.
 *
 * - A diretriz citada precisa ter sido entregue àquele especialista nesta revisão.
 * - Desvio: o trecho precisa estar, em palavras inteiras, na cláusula indicada, e não pode
 *   ser recortado de um jeito que esconda uma negação.
 * - Ausência: a diretriz precisa ser obrigatória no manual.
 * - A explicação e a sugestão só citam diretrizes entregues.
 *
 * O motivo da reprovação é escrito para o especialista, que pode corrigir e registrar de novo.
 * Nada é corrigido aqui por aproximação: um trecho quase igual é um trecho errado.
 */
export function verifyFinding(proposal: ProposedFinding, clauses: Clause[], delivered: ReadonlyMap<string, Guideline>): Verdict {
  const code = proposal.guideline.trim().toUpperCase();
  const guideline = delivered.get(code);
  if (!guideline) {
    return { ok: false, reason: `a diretriz ${proposal.guideline.trim()} não foi entregue a você nesta revisão. Use buscar_no_manual e cite o código de uma diretriz que você recebeu.` };
  }
  if (!proposal.explanation.trim()) return { ok: false, reason: 'falta a explicação: diga em que o contrato contraria a diretriz.' };
  if (!proposal.suggestion.trim()) return { ok: false, reason: 'falta a redação sugerida para a cláusula.' };
  // A explicação e a sugestão são texto livre do modelo: o mínimo é não citarem diretriz que ele não recebeu.
  const [foreign] = foreignCodes(`${proposal.explanation} ${proposal.suggestion}`, delivered.keys());
  if (foreign) return { ok: false, reason: `a explicação ou a sugestão cita ${foreign}, que não foi entregue a você. Cite só diretrizes que você recebeu.` };

  const base = { guideline: code, explanation: proposal.explanation.trim(), suggestion: proposal.suggestion.trim() };

  if (proposal.kind === 'ausencia') {
    if (!guideline.mandatory) {
      return {
        ok: false,
        reason: `a diretriz ${code} não é obrigatória no manual, e ausência só vale para diretriz obrigatória. Não registre este ponto como desvio em outra cláusula: um desvio exige uma frase do contrato que contrarie a diretriz.`,
      };
    }
    return { ok: true, finding: { ...base, kind: 'ausencia', clause: '', excerpt: '' } };
  }

  const clause = findClause(clauses, proposal.clause);
  if (!clause) {
    return { ok: false, reason: `a cláusula "${proposal.clause.trim()}" não existe no contrato. As cláusulas são: ${clauses.map((item) => item.number).join(', ')}.` };
  }
  const parts = fragments(proposal.excerpt);
  if (parts.join(' ').length < MIN_EXCERPT) {
    return { ok: false, reason: 'o trecho é curto demais para localizar o problema. Copie a frase do contrato que contraria a diretriz.' };
  }
  if (parts.length > 1 && parts.some((part) => part.split(/\s+/).length < 2)) {
    return { ok: false, reason: 'cada parte do trecho, entre as omissões, precisa ter ao menos duas palavras.' };
  }
  const text = canonical(clause.text);
  const spans = locate(text, parts);
  if (!spans) {
    const elsewhere = clauses.find((other) => other !== clause && locate(canonical(other.text), parts));
    if (elsewhere) return { ok: false, reason: `o trecho está na cláusula ${elsewhere.number}, não na ${clause.number}. Corrija o número da cláusula.` };
    return { ok: false, reason: `o trecho não está na cláusula ${clause.number}, palavra por palavra. Copie o trecho exato do contrato, sem resumir nem corrigir.` };
  }
  const cut = misleadingCut(text, spans);
  if (cut) return { ok: false, reason: cut };
  return { ok: true, finding: { ...base, kind: 'desvio', clause: clause.number, excerpt: proposal.excerpt.trim() } };
}
