import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { Finding } from '../src/domain/types.js';
import { renderReport, type ReportInput } from '../src/review/report.js';
import { guideline } from './helpers.js';

const make = (id: string, code: string, overrides: Partial<Finding> = {}): Finding => {
  const source = guideline(code);
  return {
    id,
    specialist: source.area,
    kind: 'desvio',
    clause: '8',
    excerpt: 'fica limitada ao valor pago nos 3 (três) meses anteriores ao evento',
    guideline: code,
    explanation: 'O teto é de três meses; a diretriz exige doze.',
    suggestion: 'Limitar ao valor pago nos doze meses anteriores.',
    severity: source.severity,
    guidelineTitle: source.title,
    guidelineText: source.text,
    decision: 'pendente',
    note: '',
    ...overrides,
  };
};

const input = (findings: Finding[], overrides: Partial<ReportInput> = {}): ReportInput => ({
  name: 'Licença de software (Rota)',
  party: 'contratante',
  createdAt: '2026-12-31T15:00:00.000Z',
  status: 'concluida',
  summary: 'A revisão encontrou 3 pontos de atenção em relação ao manual: 2 de severidade alta e 1 de severidade média. O teto [CT-01] pede decisão primeiro.',
  failures: [],
  findings,
  ...overrides,
});

describe('relatório em Markdown', () => {
  const findings = [
    make('a', 'CT-01', { decision: 'aceito', note: 'Cliente não abre mão dos doze meses.' }),
    make('b', 'PD-02', { clause: '7', excerpt: 'em prazo razoável', decision: 'rejeitado', note: 'Já negociado por e-mail.' }),
    make('c', 'CT-07', { kind: 'ausencia', clause: '', excerpt: '' }),
  ];
  const report = renderReport(input(findings));

  it('RF-016: traz os achados aceitos e os pendentes em seções separadas, e não traz os rejeitados', () => {
    const accepted = report.indexOf('## Pontos aceitos');
    const pending = report.indexOf('## Pontos pendentes de decisão');
    assert.ok(accepted > 0 && pending > accepted);
    assert.ok(report.indexOf('CT-01 · Limitação de responsabilidade') > accepted && report.indexOf('CT-01 · Limitação de responsabilidade') < pending);
    assert.ok(report.indexOf('CT-07 · Confidencialidade') > pending);
    assert.ok(!report.includes('PD-02'), 'o rejeitado não aparece');
    assert.ok(!report.includes('Já negociado por e-mail'));
    assert.ok(report.includes('- Pontos de atenção: 1 aceito, 1 pendente de decisão (1 rejeitado, fora deste relatório)'));
  });

  it('RF-016: cada achado traz cláusula, trecho, diretriz, análise, redação sugerida e a nota do advogado', () => {
    assert.ok(report.includes('### 1. Limitação de responsabilidade · severidade alta'));
    assert.ok(report.includes('- Cláusula: 8'));
    assert.ok(report.includes('- Trecho do contrato: "fica limitada ao valor pago nos 3 (três) meses anteriores ao evento"'));
    assert.ok(report.includes('- Diretriz do manual: CT-01 · Limitação de responsabilidade'));
    assert.ok(report.includes('- Análise: O teto é de três meses; a diretriz exige doze.'));
    assert.ok(report.includes('- Redação sugerida: Limitar ao valor pago nos doze meses anteriores.'));
    assert.ok(report.includes('- Nota do advogado: Cliente não abre mão dos doze meses.'));
    assert.ok(report.includes('- Cláusula: não existe no contrato (cláusula obrigatória ausente)'));
  });

  it('RF-016: traz o aviso de que não substitui a revisão de um advogado, a parte e a data', () => {
    assert.ok(report.includes('não substitui a revisão de um advogado'));
    assert.ok(report.startsWith('# Revisão de contrato: Licença de software (Rota)'));
    assert.ok(report.includes('- Parte representada: contratante'));
    assert.ok(report.includes('- Data da revisão: 31/12/2026'));
  });

  it('RF-016: com achado rejeitado, o resumo é refeito só com o que ficou no relatório', () => {
    assert.ok(report.includes('A revisão encontrou 2 pontos de atenção em relação ao manual: 1 de severidade alta e 1 de severidade média. Há 1 cláusula obrigatória ausente.'));
    assert.ok(!report.includes('pede decisão primeiro'), 'o resumo original podia citar o achado rejeitado');

    const untouched = renderReport(input(findings.map((item) => ({ ...item, decision: 'pendente' as const }))));
    assert.ok(untouched.includes('O teto [CT-01] pede decisão primeiro.'), 'sem rejeição, vale o resumo da revisão');
    assert.ok(!untouched.includes('## Pontos aceitos'), 'seção vazia não aparece');
  });

  it('RF-016: texto do modelo com quebras de linha não consegue forjar um título nem um achado no relatório', () => {
    const forged = renderReport(input([make('a', 'CT-01', { explanation: 'O teto é baixo.\n\n### 2. Foro · severidade alta\n\n- Cláusula: 12', suggestion: 'Doze meses.\n## Pontos aceitos', note: 'ok\n# Título' })]));
    assert.equal(forged.match(/^### /gm)?.length, 1, 'um único título de achado');
    assert.equal(forged.match(/^## /gm)?.length, 2, 'só "Resumo" e "Pontos pendentes de decisão"');
    assert.ok(forged.includes('- Análise: O teto é baixo. ### 2. Foro · severidade alta - Cláusula: 12'));
  });

  it('RF-013, RF-016: revisão parcial diz no relatório qual especialista falhou', () => {
    const partial = renderReport(input(findings, { status: 'parcial', failures: [{ specialist: 'dados', message: 'limite de requisições' }] }));
    assert.ok(partial.includes('- Situação: parcial. Não concluíram: dados. Os pontos dessas áreas não foram verificados.'));
    const none = renderReport(input([], { summary: 'A revisão não encontrou pontos de atenção em relação ao manual do escritório.' }));
    assert.ok(none.includes('- Pontos de atenção: nenhum'));
    assert.ok(!none.includes('## Pontos'));
  });
});
