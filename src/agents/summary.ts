import { SEVERITY_LABEL, type Finding, type Party } from '../domain/types.js';
import { messageText, type RunOptions } from './messages.js';
import type { ChatModel } from './model.js';

const SUMMARY_PROMPT = `Você escreve o resumo de uma revisão de contrato para o advogado responsável. Você recebe a lista de pontos de atenção já conferidos contra o manual do escritório.

Escreva um parágrafo de até 100 palavras dizendo quais pontos pedem decisão primeiro e por quê, começando pelo mais grave. Ao mencionar um ponto, cite o código da diretriz entre colchetes, como [CT-01].

Não diga quantos pontos há nem quantos são de cada severidade: essa contagem é feita pelo sistema e aparece antes do seu parágrafo. Use só o que está na lista: não acrescente riscos, números nem recomendações que não estejam nela. Texto corrido, sem formatação.`;

function describe(finding: Finding): string {
  const where = finding.kind === 'ausencia' ? 'cláusula ausente' : `cláusula ${finding.clause}`;
  return `- [${finding.guideline}] ${finding.guidelineTitle} · severidade ${SEVERITY_LABEL[finding.severity]} · ${where} · ${finding.explanation}`;
}

/**
 * Pede ao modelo o parágrafo de prioridades do resumo. As contagens não são pedidas a ele:
 * na primeira execução real o modelo contou 10 achados onde havia 11. Quem chama confere o
 * resultado e acrescenta as contagens por código.
 */
export async function writeSummary(model: ChatModel, findings: Finding[], party: Party, options: RunOptions = {}): Promise<string> {
  const message = await model.invoke(
    [
      { role: 'system', content: SUMMARY_PROMPT },
      { role: 'user', content: `O escritório representa a ${party}.\n\nPontos de atenção:\n${findings.map(describe).join('\n')}` },
    ],
    { callbacks: options.callbacks ?? [], runName: 'resumo' },
  );
  return messageText(message);
}
