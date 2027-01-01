import { SEVERITY_LABEL } from '../domain/types.js';
import type { EvaluationData, Gold, Score } from './score.js';

const mark = (passed: boolean) => (passed ? '✅' : '❌');
const cell = (text: string) => text.replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();

/** O relatório da avaliação, em Markdown. Puro. */
export function renderEvaluation(gold: Gold, data: EvaluationData, score: Score): string {
  const lines: string[] = [
    '# Avaliação com o modelo real',
    '',
    `Gerado por \`npm run avaliar\` em ${data.ranAt.slice(0, 10)}, com o modelo \`${data.model}\`, o Weaviate e o modelo de vetores reais. Os contratos são os de \`exemplos/\`, com desvios plantados contra o manual de exemplo; o gabarito está em \`exemplos/gabarito.json\`.`,
    '',
    'É uma rodada única. As respostas de um modelo variam entre execuções, então os números abaixo são uma medida, não uma garantia. A exceção é o CS-2, que é imposto por código.',
    '',
    '## Critérios de sucesso',
    '',
    '| Critério | O que mede | Meta | Medido | |',
    '| --- | --- | --- | --- | --- |',
    ...score.criteria.map((criterion) => `| ${criterion.id} | ${criterion.description} | ${criterion.target} | ${criterion.measured} | ${mark(criterion.passed)} |`),
    '',
    '## Por contrato',
    '',
    '| Contrato | Plantados | Achados | Exibidos | Fora do gabarito | Reprovados pela conferência | Chamadas | Duração | Custo |',
    '| --- | --- | --- | --- | --- | --- | --- | --- | --- |',
  ];
  for (const item of score.contracts) {
    const run = data.contracts.find((candidate) => candidate.id === item.id);
    if (!run) continue;
    lines.push(`| ${item.nome} | ${item.planted} | ${item.found.length} | ${item.shown} | ${item.extras.length} | ${run.rejected} | ${run.modelCalls} | ${(run.durationMs / 1000).toFixed(1)} s | US$ ${run.costUsd.toFixed(4)} |`);
  }
  lines.push('', '"Reprovados pela conferência" são registros que um especialista tentou fazer e o código barrou (trecho que não está no contrato, diretriz não entregue). Eles não chegam ao advogado.', '');

  for (const item of score.contracts) {
    const run = data.contracts.find((candidate) => candidate.id === item.id);
    const expected = gold.contratos.find((contract) => contract.id === item.id);
    if (!run || !expected) continue;
    lines.push(`### ${item.nome}`, '', `Parte representada: ${expected.parte}. Situação: ${run.status}.${run.triageFallback ? ' A triagem falhou e tudo foi a todos.' : ''}`, '');
    if (expected.itens.length > 0) {
      lines.push('| Diretriz | Onde | O que foi plantado | Resultado |', '| --- | --- | --- | --- |');
      for (const goldItem of expected.itens) {
        const missed = item.missed.find((candidate) => candidate.item === goldItem);
        const where = goldItem.tipo === 'ausencia' ? 'ausente' : `cláusula ${goldItem.clausula}`;
        lines.push(`| ${goldItem.diretriz} | ${where} | ${cell(goldItem.nota)} | ${missed ? `❌ não achado. ${cell(missed.diagnosis)}` : '✅ achado'} |`);
      }
      lines.push('');
    } else {
      lines.push('Contrato de controle: nenhum desvio plantado.', '');
    }
    if (item.extras.length > 0) {
      lines.push('Achados fora do gabarito:', '');
      for (const { finding, acceptable } of item.extras) {
        const where = finding.kind === 'ausencia' ? 'ausência' : `cláusula ${finding.clause}`;
        const verdict = acceptable ? `pertinente na leitura: ${acceptable.motivo}` : 'não pertinente';
        lines.push(`- **${finding.guideline}** (${where}, severidade ${SEVERITY_LABEL[finding.severity]}): ${cell(finding.explanation)} — *${verdict}*`);
      }
      lines.push('');
    }
  }

  if (data.questions.length > 0) {
    lines.push('## Consultas ao manual', '', '| Pergunta | Esperado | Respondeu | Citou | Resultado |', '| --- | --- | --- | --- | --- |');
    for (const question of data.questions) {
      const expected = gold.consultas.find((item) => item.pergunta === question.pergunta)?.diretrizes ?? [];
      const ok = expected.length === 0 ? !question.grounded : question.grounded && expected.every((code) => question.citations.includes(code));
      lines.push(`| ${cell(question.pergunta)} | ${expected.join(', ') || 'frase fixa (fora do manual)'} | ${question.specialist} | ${question.citations.join(', ') || 'frase fixa'} | ${mark(ok)} |`);
    }
    lines.push('');
    for (const question of data.questions) lines.push(`**${question.pergunta}**`, '', `> ${question.answer.replace(/\n+/g, '\n> ')}`, '');
  }

  const totalCost = data.contracts.reduce((sum, run) => sum + run.costUsd, 0) + data.questions.reduce((sum, question) => sum + question.costUsd, 0);
  const usage = data.contracts.reduce((sum, run) => ({ input: sum.input + run.usage.inputTokens, read: sum.read + run.usage.cacheReadTokens, write: sum.write + run.usage.cacheWriteTokens, output: sum.output + run.usage.outputTokens }), { input: 0, read: 0, write: 0, output: 0 });
  lines.push(
    '## Custo',
    '',
    `A rodada inteira custou US$ ${totalCost.toFixed(4)}. Nas revisões: ${usage.input} tokens de entrada a preço cheio, ${usage.read} lidos do cache, ${usage.write} gravados no cache e ${usage.output} de saída.`,
    '',
    '## Como ler',
    '',
    '- Um item plantado conta como achado quando existe um achado com a mesma diretriz na mesma cláusula, ou um achado de ausência da mesma diretriz.',
    '- "Pertinente na leitura" é julgamento de quem desenvolveu o sistema, registrado em `aceitaveis` no gabarito depois de ler a rodada. Não é medição independente.',
    '- O diagnóstico de um item não achado aponta o primeiro elo que quebrou: triagem, recuperação, especialista ou conferência.',
    '- Os dados brutos estão em `docs/avaliacao.json`. `npm run avaliar -- --reavaliar` refaz este relatório sem chamar o modelo.',
  );
  return `${lines.join('\n').trimEnd()}\n`;
}
