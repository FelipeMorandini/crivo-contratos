import { SEVERITY_LABEL, type Finding, type Party, type ReviewStatus } from '../domain/types.js';
import { fallbackSummary } from './consolidate.js';

export interface ReportInput {
  name: string;
  party: Party;
  /** Data e hora da revisão, ISO. */
  createdAt: string;
  status: ReviewStatus;
  summary: string;
  failures: { specialist: string; message: string }[];
  findings: Finding[];
}

const DISCLAIMER =
  'Este relatório foi produzido com apoio de uma ferramenta automatizada, que compara o contrato com o manual do escritório. Ele não substitui a revisão de um advogado, e cada ponto foi ou deve ser decidido por um.';

const STATUS_LABEL: Record<ReviewStatus, string> = { em_andamento: 'em andamento', concluida: 'concluída', parcial: 'parcial', falhou: 'não concluída' };

function date(iso: string): string {
  const [year, month, day] = iso.slice(0, 10).split('-');
  return `${day}/${month}/${year}`;
}

/** Texto vindo do modelo ou do usuário, em uma linha: uma quebra permitiria forjar um título ou um achado. */
const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim();

const count = (total: number, singular: string, plural: string) => `${total} ${total === 1 ? singular : plural}`;

function section(title: string, findings: Finding[]): string[] {
  if (findings.length === 0) return [];
  const lines = [`## ${title}`, ''];
  findings.forEach((finding, index) => {
    lines.push(`### ${index + 1}. ${oneLine(finding.guidelineTitle)} · severidade ${SEVERITY_LABEL[finding.severity]}`, '');
    if (finding.kind === 'ausencia') lines.push('- Cláusula: não existe no contrato (cláusula obrigatória ausente)');
    else lines.push(`- Cláusula: ${finding.clause}`, `- Trecho do contrato: "${oneLine(finding.excerpt)}"`);
    lines.push(`- Diretriz do manual: ${finding.guideline} · ${oneLine(finding.guidelineTitle)}`, `- Análise: ${oneLine(finding.explanation)}`, `- Redação sugerida: ${oneLine(finding.suggestion)}`);
    if (finding.note) lines.push(`- Nota do advogado: ${oneLine(finding.note)}`);
    lines.push('');
  });
  return lines;
}

/**
 * O relatório da revisão em Markdown (RF-016): achados aceitos e pendentes em seções
 * separadas, sem os rejeitados. Puro: recebe os dados, devolve o texto.
 */
export function renderReport(input: ReportInput): string {
  const accepted = input.findings.filter((finding) => finding.decision === 'aceito');
  const pending = input.findings.filter((finding) => finding.decision === 'pendente');
  const rejected = input.findings.length - accepted.length - pending.length;

  const parts = [accepted.length > 0 ? count(accepted.length, 'aceito', 'aceitos') : '', pending.length > 0 ? count(pending.length, 'pendente de decisão', 'pendentes de decisão') : ''].filter(Boolean);
  const excluded = rejected > 0 ? ` (${count(rejected, 'rejeitado', 'rejeitados')}, fora deste relatório)` : '';
  const points = parts.length > 0 ? `${parts.join(', ')}${excluded}` : `nenhum${excluded}`;

  const situation =
    input.failures.length > 0
      ? `${STATUS_LABEL[input.status]}. Não concluíram: ${input.failures.map((failure) => failure.specialist).join(', ')}. Os pontos dessas áreas não foram verificados.`
      : STATUS_LABEL[input.status];

  // O resumo da revisão foi escrito antes das decisões e pode citar um ponto que o advogado rejeitou.
  const summary = rejected > 0 ? fallbackSummary([...accepted, ...pending]) : input.summary;

  return [
    `# Revisão de contrato: ${oneLine(input.name)}`,
    '',
    `- Parte representada: ${input.party}`,
    `- Data da revisão: ${date(input.createdAt)}`,
    `- Situação: ${situation}`,
    `- Pontos de atenção: ${points}`,
    '',
    `> ${DISCLAIMER}`,
    '',
    '## Resumo',
    '',
    oneLine(summary),
    '',
    ...section('Pontos aceitos', accepted),
    ...section('Pontos pendentes de decisão', pending),
  ]
    .join('\n')
    .trimEnd()
    .concat('\n');
}
