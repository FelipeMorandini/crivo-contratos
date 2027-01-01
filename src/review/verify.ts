import { findClause } from '../domain/clauses.js';
import { canonical } from '../domain/text.js';
import type { Clause, Guideline, ProposedFinding } from '../domain/types.js';

export type Verdict = { ok: true; finding: ProposedFinding } | { ok: false; reason: string };

/** Abaixo disso um trecho casa com o contrato por acaso e não localiza o problema. */
const MIN_EXCERPT = 12;
/** Marcas de omissão que o especialista pode usar dentro de um trecho. */
const ELLIPSIS = /\s*(?:\[\s*(?:\.\.\.|…)\s*\]|\(\s*(?:\.\.\.|…)\s*\)|\.\.\.|…)\s*/;
const WRAPPING_QUOTES = /^["']+|["']+$/g;

/** As partes de um trecho, entre as marcas de omissão, na forma canônica. */
function fragments(excerpt: string): string[] {
  return canonical(excerpt)
    .replace(WRAPPING_QUOTES, '')
    .split(ELLIPSIS)
    .map((part) => part.trim())
    .filter(Boolean);
}

/** Verdadeiro se todas as partes existem no texto, na ordem. */
function containsInOrder(text: string, parts: string[]): boolean {
  let from = 0;
  for (const part of parts) {
    // O ponto final é tolerado: o especialista às vezes fecha a citação com um que o contrato não tem ali.
    let at = text.indexOf(part, from);
    if (at === -1 && part.endsWith('.')) at = text.indexOf(part.slice(0, -1), from);
    if (at === -1) return false;
    from = at + part.length;
  }
  return true;
}

/**
 * Confere um achado proposto por um especialista. É a única porta para um achado existir.
 *
 * - A diretriz citada precisa ter sido entregue àquele especialista nesta revisão.
 * - Desvio: o trecho precisa estar, palavra por palavra, na cláusula indicada.
 * - Ausência: a diretriz precisa ser obrigatória no manual.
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

  const base = { guideline: code, explanation: proposal.explanation.trim(), suggestion: proposal.suggestion.trim() };

  if (proposal.kind === 'ausencia') {
    if (!guideline.mandatory) {
      return { ok: false, reason: `a diretriz ${code} não é obrigatória no manual. Ausência só vale para diretriz obrigatória; se há uma cláusula que a contraria, registre um desvio.` };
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
  if (!containsInOrder(canonical(clause.text), parts)) {
    const elsewhere = clauses.find((other) => other !== clause && containsInOrder(canonical(other.text), parts));
    if (elsewhere) return { ok: false, reason: `o trecho está na cláusula ${elsewhere.number}, não na ${clause.number}. Corrija o número da cláusula.` };
    return { ok: false, reason: `o trecho não está na cláusula ${clause.number}, palavra por palavra. Copie o trecho exato do contrato, sem resumir nem corrigir.` };
  }
  return { ok: true, finding: { ...base, kind: 'desvio', clause: clause.number, excerpt: proposal.excerpt.trim() } };
}
