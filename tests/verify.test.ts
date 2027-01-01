import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { describe, it } from 'node:test';
import { segmentContract } from '../src/contracts/segment.js';
import { citedCodes, citesOnly } from '../src/domain/citations.js';
import type { Guideline, ProposedFinding } from '../src/domain/types.js';
import { loadManual } from '../src/manual/parser.js';
import { consolidate, fallbackSummary } from '../src/review/consolidate.js';
import { verifyFinding } from '../src/review/verify.js';

const clauses = segmentContract(readFileSync('exemplos/saas.txt', 'utf8'));
const manual = loadManual('manual');
const byCode = new Map(manual.guidelines.map((g) => [g.code, g]));
const delivered = (...codes: string[]) => new Map(codes.map((code) => [code, byCode.get(code) as Guideline]));

const deviation = (overrides: Partial<ProposedFinding> = {}): ProposedFinding => ({
  kind: 'desvio',
  clause: '8',
  excerpt: 'fica limitada ao valor pago pela CONTRATANTE nos 3 (três) meses anteriores ao evento',
  guideline: 'CT-01',
  explanation: 'O teto é de três meses, abaixo dos doze meses que a diretriz exige.',
  suggestion: 'A responsabilidade total de cada parte fica limitada ao valor pago nos doze meses anteriores ao evento.',
  ...overrides,
});

const reason = (proposal: ProposedFinding, evidence = delivered('CT-01', 'CT-07', 'CT-03')) => {
  const verdict = verifyFinding(proposal, clauses, evidence);
  return verdict.ok ? 'aceito' : verdict.reason;
};

describe('conferência de achados', () => {
  it('RF-010: aceita o desvio cujo trecho está na cláusula e cuja diretriz foi entregue', () => {
    const verdict = verifyFinding(deviation({ clause: 'Cláusula 8.1', guideline: ' ct-01 ' }), clauses, delivered('CT-01'));
    assert.equal(verdict.ok, true);
    assert.deepEqual(verdict.ok && [verdict.finding.clause, verdict.finding.guideline, verdict.finding.kind], ['8', 'CT-01', 'desvio']);
  });

  it('RF-010: ignora diferenças de espaços, quebras de linha e tipo de aspas, mas não de palavras', () => {
    assert.equal(reason(deviation({ excerpt: 'fica  limitada ao valor pago\npela CONTRATANTE nos 3 (três) meses' })), 'aceito');
    assert.equal(reason(deviation({ clause: '1', excerpt: 'plataforma de gestão de entregas “Rota”, disponibilizada em nuvem' })), 'aceito');
    assert.equal(reason(deviation({ excerpt: '"fica limitada ao valor pago pela CONTRATANTE nos 3 (três) meses anteriores ao evento."' })), 'aceito', 'aspas em volta do trecho');
    assert.equal(
      reason(deviation({ excerpt: 'fica limitada ao valor pago pela CONTRATANTE nos 6 (seis) meses anteriores ao evento' })),
      'o trecho não está na cláusula 8, palavra por palavra. Copie o trecho exato do contrato, sem resumir nem corrigir.',
    );
  });

  it('RF-010: aceita trecho com partes omitidas por [...], desde que cada parte exista, na ordem', () => {
    assert.equal(reason(deviation({ excerpt: 'A responsabilidade total da CONTRATADA [...] fica limitada ao valor pago pela CONTRATANTE nos 3 (três) meses' })), 'aceito');
    assert.equal(reason(deviation({ excerpt: '... fica limitada ao valor pago pela CONTRATANTE nos 3 (três) meses ...' })), 'aceito');
    assert.match(reason(deviation({ excerpt: 'fica limitada ao valor pago [...] A responsabilidade total da CONTRATADA' })), /^o trecho não está na cláusula 8/);
    assert.match(reason(deviation({ excerpt: 'A responsabilidade total [...] ilimitada em qualquer hipótese' })), /^o trecho não está na cláusula 8/);
  });

  it('RF-010: reprova trecho que está em outra cláusula, dizendo qual', () => {
    assert.equal(
      reason(deviation({ clause: '9' })),
      'o trecho está na cláusula 8, não na 9. Corrija o número da cláusula.',
    );
  });

  it('RF-010: reprova cláusula inexistente, trecho curto e diretriz que não foi entregue', () => {
    assert.match(reason(deviation({ clause: '40' })), /^a cláusula "40" não existe no contrato\. As cláusulas são: preâmbulo, 1, 2, /);
    assert.equal(reason(deviation({ excerpt: 'limitada' })), 'o trecho é curto demais para localizar o problema. Copie a frase do contrato que contraria a diretriz.');
    assert.equal(
      reason(deviation({ guideline: 'CT-09' })),
      'a diretriz CT-09 não foi entregue a você nesta revisão. Use buscar_no_manual e cite o código de uma diretriz que você recebeu.',
    );
    assert.equal(reason(deviation({ guideline: 'lei 13.709' })), 'a diretriz lei 13.709 não foi entregue a você nesta revisão. Use buscar_no_manual e cite o código de uma diretriz que você recebeu.');
  });

  it('RF-010: o trecho precisa casar em palavras inteiras: um pedaço de palavra pode inverter o sentido', () => {
    const own = [{ number: '1', heading: '1.', text: '1. A responsabilidade da CONTRATADA é ilimitada ao valor do dano causado à CONTRATANTE.' }];
    const verdict = verifyFinding(deviation({ clause: '1', excerpt: 'limitada ao valor do dano causado' }), own, delivered('CT-01'));
    assert.deepEqual(verdict, { ok: false, reason: 'o trecho não está na cláusula 1, palavra por palavra. Copie o trecho exato do contrato, sem resumir nem corrigir.' });
    assert.equal(verifyFinding(deviation({ clause: '1', excerpt: 'é ilimitada ao valor do dano causado' }), own, delivered('CT-01')).ok, true);
  });

  it('RF-010: uma omissão não pode esconder uma negação nem montar um trecho com palavras soltas', () => {
    const own = [{ number: '1', heading: '1.', text: '1. A CONTRATADA não utilizará os dados pessoais para finalidade própria, de modo algum, a qualquer tempo, ainda que o contrato termine.' }];
    const check = (excerpt: string) => {
      const verdict = verifyFinding(deviation({ clause: '1', excerpt }), own, delivered('CT-01'));
      return verdict.ok ? 'aceito' : verdict.reason;
    };
    assert.equal(check('A CONTRATADA [...] utilizará os dados pessoais para finalidade própria'), 'a omissão com [...] pulou só 5 caracteres do contrato. Copie esse pedaço inteiro em vez de omitir.');
    assert.equal(check('utilizará os dados pessoais para finalidade própria'), 'o trecho começa logo depois de "não", o que muda o sentido. Inclua essa palavra no trecho.');
    assert.equal(check('de [...] a [...] o contrato termine'), 'cada parte do trecho, entre as omissões, precisa ter ao menos duas palavras.');
    assert.equal(check('A CONTRATADA não utilizará os dados pessoais [...] ainda que o contrato termine'), 'aceito', 'omissão longa, com a negação dentro do trecho');
  });

  it('RF-010: a explicação e a sugestão só podem citar diretrizes entregues', () => {
    assert.equal(
      reason(deviation({ explanation: 'O teto contraria a CT-01 e também a CT-09, sobre níveis de serviço.' })),
      'a explicação ou a sugestão cita CT-09, que não foi entregue a você. Cite só diretrizes que você recebeu.',
    );
    assert.equal(reason(deviation({ suggestion: 'Adotar a redação da ct-07 e da CT 03.' })), 'aceito', 'códigos entregues, em qualquer grafia');
    assert.equal(reason(deviation({ suggestion: 'Adotar a redação da CT 99.' })), 'a explicação ou a sugestão cita CT-99, que não foi entregue a você. Cite só diretrizes que você recebeu.');
  });

  it('RF-009: achado sem explicação ou sem redação sugerida é reprovado', () => {
    assert.equal(reason(deviation({ explanation: '  ' })), 'falta a explicação: diga em que o contrato contraria a diretriz.');
    assert.equal(reason(deviation({ suggestion: '' })), 'falta a redação sugerida para a cláusula.');
  });

  it('RF-010: ausência só vale para diretriz entregue e marcada como obrigatória', () => {
    const absence = deviation({ kind: 'ausencia', clause: '', excerpt: '', guideline: 'CT-07', explanation: 'O contrato não tem cláusula de confidencialidade.' });
    const verdict = verifyFinding({ ...absence, clause: '5', excerpt: 'texto que o modelo mandou por engano' }, clauses, delivered('CT-07'));
    assert.deepEqual(verdict.ok && [verdict.finding.kind, verdict.finding.clause, verdict.finding.excerpt], ['ausencia', '', ''], 'ausência não tem cláusula nem trecho (RF-009)');

    assert.equal(reason({ ...absence, guideline: 'CT-03' }), 'a diretriz CT-03 não é obrigatória no manual, e ausência só vale para diretriz obrigatória. Não registre este ponto como desvio em outra cláusula: um desvio exige uma frase do contrato que contrarie a diretriz.');
    assert.match(reason({ ...absence, guideline: 'PD-01' }), /^a diretriz PD-01 não foi entregue/);
  });
});

describe('consolidação', () => {
  const accepted = [
    { ...deviation({ clause: '9', guideline: 'CT-03', excerpt: 'pagará à CONTRATADA todas as mensalidades vincendas' }), specialist: 'contratual' },
    { ...deviation({ kind: 'ausencia', clause: '', excerpt: '', guideline: 'CT-07' }), specialist: 'contratual' },
    { ...deviation(), specialist: 'contratual' },
    { ...deviation({ explanation: 'Mesmo achado, registrado por outro especialista.' }), specialist: 'dados' },
    { ...deviation({ clause: '7', guideline: 'PD-02', excerpt: 'em prazo razoável' }), specialist: 'dados' },
  ];
  let next = 0;
  const findings = consolidate(accepted, byCode, clauses, () => `a${(next += 1)}`);

  it('RF-012: elimina duplicados (mesma cláusula e mesma diretriz) e ordena por severidade e posição', () => {
    assert.deepEqual(
      findings.map((f) => [f.guideline, f.clause, f.severity, f.specialist]),
      [
        ['PD-02', '7', 'alta', 'dados'],
        ['CT-01', '8', 'alta', 'contratual'],
        ['CT-03', '9', 'media', 'contratual'],
        ['CT-07', '', 'media', 'contratual'],
      ],
    );
  });

  it('RF-011: a severidade e o texto vêm da diretriz do manual, e todo achado nasce pendente', () => {
    const liability = findings.find((f) => f.guideline === 'CT-01');
    assert.equal(liability?.severity, byCode.get('CT-01')?.severity);
    assert.equal(liability?.guidelineTitle, 'Limitação de responsabilidade');
    assert.equal(liability?.guidelineText, byCode.get('CT-01')?.text);
    assert.ok(findings.every((f) => f.decision === 'pendente' && f.note === '' && f.id.startsWith('a')));
  });

  it('RF-011: o achado proposto não tem campo de severidade para o modelo preencher', () => {
    const proposal = deviation() as unknown as Record<string, unknown>;
    assert.ok(!('severity' in proposal) && !('severidade' in proposal));
    const forged = consolidate([{ ...deviation(), specialist: 'x', severity: 'baixa' } as never], byCode, clauses, () => 'z');
    assert.equal(forged[0]?.severity, 'alta', 'um campo a mais na entrada não muda a severidade');
  });

  it('RF-012: o resumo de reserva traz só contagens, e um resumo só vale se citar diretrizes de achados conferidos', () => {
    assert.equal(fallbackSummary(findings), 'A revisão encontrou 4 pontos de atenção em relação ao manual: 2 de severidade alta e 2 de severidade média. Há 1 cláusula obrigatória ausente.');
    assert.equal(fallbackSummary([]), 'A revisão não encontrou pontos de atenção em relação ao manual do escritório.');
    const allowed = findings.map((f) => f.guideline);
    assert.deepEqual(citedCodes('O teto [CT-01] e a multa (CT-03); ver também CT-01.'), ['CT-01', 'CT-03']);
    assert.deepEqual(citedCodes('Ver ct-08 e CT 09, em até 30 dias, conforme a ISO-27001.'), ['CT-08', 'CT-09'], 'grafias que um modelo usa; números soltos não são códigos');
    assert.equal(citesOnly('O foro (ct-08) é estrangeiro.', allowed), false);
    assert.equal(citesOnly('O teto [CT-01] está abaixo do manual.', allowed), true);
    assert.equal(citesOnly('O foro [CT-08] é estrangeiro.', allowed), false);
  });
});
