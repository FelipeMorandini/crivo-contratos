import { SEVERITIES, SEVERITY_LABEL, type Clause, type Finding, type Guideline, type ProposedFinding, type Severity } from '../domain/types.js';

/** Achado que passou pela conferência, com o especialista que o registrou. */
export interface AcceptedFinding extends ProposedFinding {
  specialist: string;
}

/**
 * Junta os achados conferidos de todos os especialistas: tira os duplicados, acrescenta a
 * severidade e o texto da diretriz (do manual, nunca do modelo) e ordena por gravidade.
 */
export function consolidate(accepted: AcceptedFinding[], guidelines: ReadonlyMap<string, Guideline>, clauses: Clause[], newId: () => string): Finding[] {
  const position = new Map(clauses.map((clause, index) => [clause.number, index]));
  const seen = new Set<string>();
  const findings: Finding[] = [];

  for (const item of accepted) {
    const key = `${item.kind}|${item.clause}|${item.guideline}`;
    const guideline = guidelines.get(item.guideline);
    // Sem a diretriz não há severidade nem texto para mostrar: o achado não tem como ser exibido.
    if (seen.has(key) || !guideline) continue;
    seen.add(key);
    findings.push({
      id: newId(),
      specialist: item.specialist,
      kind: item.kind,
      clause: item.clause,
      excerpt: item.excerpt,
      guideline: item.guideline,
      explanation: item.explanation,
      suggestion: item.suggestion,
      severity: guideline.severity,
      guidelineTitle: guideline.title,
      guidelineText: guideline.text,
      decision: 'pendente',
      note: '',
    });
  }

  const rank = (severity: Severity) => SEVERITIES.indexOf(severity);
  // Ausências não têm cláusula: ficam depois dos desvios da mesma severidade.
  const place = (finding: Finding) => (finding.kind === 'ausencia' ? Number.MAX_SAFE_INTEGER : (position.get(finding.clause) ?? 0));
  return findings.sort((a, b) => rank(a.severity) - rank(b.severity) || place(a) - place(b) || a.guideline.localeCompare(b.guideline));
}

/**
 * O que o resumo precisa dizer antes de qualquer outra coisa quando a revisão não cobriu tudo.
 * Sem isso, uma revisão em que ninguém terminou diria "nenhum ponto de atenção".
 */
export function completionNote(status: 'concluida' | 'parcial' | 'falhou', failed: string[]): string {
  if (status === 'falhou') return 'A revisão não foi concluída: nenhum especialista terminou, e nada foi verificado.';
  if (status === 'parcial') return `Revisão parcial: não concluíram ${failed.join(', ')}, e os pontos dessas áreas não foram verificados.`;
  return '';
}

/** Resumo montado por código, usado quando o resumo do modelo falha ou cita o que não foi conferido. */
export function fallbackSummary(findings: Finding[]): string {
  if (findings.length === 0) return 'A revisão não encontrou pontos de atenção em relação ao manual do escritório.';
  const counts = SEVERITIES.map((severity) => ({ severity, total: findings.filter((finding) => finding.severity === severity).length })).filter((item) => item.total > 0);
  const parts = counts.map((item) => `${item.total} de severidade ${SEVERITY_LABEL[item.severity]}`);
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(', ')} e ${parts.at(-1)}` : parts[0];
  const absences = findings.filter((finding) => finding.kind === 'ausencia').length;
  const points = findings.length === 1 ? '1 ponto de atenção' : `${findings.length} pontos de atenção`;
  const missing = absences === 0 ? '' : absences === 1 ? ' Há 1 cláusula obrigatória ausente.' : ` Há ${absences} cláusulas obrigatórias ausentes.`;
  return `A revisão encontrou ${points} em relação ao manual: ${list}.${missing}`;
}
