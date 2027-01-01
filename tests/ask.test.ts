import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { NOT_IN_MANUAL } from '../src/agents/method.js';
import { askManual, groundedCitations, type AskDeps } from '../src/consult/ask.js';
import { caller, guideline, MemorySearch, ScriptedChatModel, specialists, tracing, type ScriptReply, type ScriptRequest } from './helpers.js';

const SEARCH = (consulta: string): ScriptReply => ({ calls: [{ name: 'buscar_no_manual', args: { consulta } }] });

/** Quem está respondendo: o especialista da área ou o generalista (sem área no prompt). */
const responder = (request: ScriptRequest) => specialists.find((specialist) => request.system.includes(`Sua área: ${specialist.description}`))?.id ?? 'geral';

function setup(route: ScriptReply, answer: (request: ScriptRequest, who: string) => ScriptReply) {
  const model = new ScriptedChatModel((request) => (caller(request) === 'roteador' ? route : answer(request, responder(request))));
  const search = new MemorySearch();
  const { sink, tracer } = tracing();
  const deps: AskDeps = { model, search, specialists, tracer, sink };
  return { model, search, sink, ask: (question: string) => askManual(deps, question) };
}

describe('consulta ao manual', () => {
  it('RF-019: a pergunta vai ao especialista escolhido, que busca na própria área e responde citando as diretrizes', async () => {
    const { search, ask, sink } = setup({ json: { especialista: 'contratual' } }, (request) =>
      request.turn === 0 ? SEARCH('limitação de responsabilidade teto de indenização') : 'Quando representamos a contratante, o teto não pode ser inferior a doze meses do valor do contrato [CT-01].',
    );
    const result = await ask('Qual o teto de responsabilidade que aceitamos?');

    assert.equal(result.grounded, true);
    assert.equal(result.specialist, 'contratual');
    assert.deepEqual(result.citations.map((item) => item.code), ['CT-01']);
    assert.ok(result.answer.includes('doze meses'));
    assert.deepEqual(search.calls.map((call) => call.area), ['contratual']);
    assert.ok(sink.events.some((item) => item.kind === 'modelo' && item.agent === 'roteador'));
    assert.ok(sink.events.some((item) => item.name === 'resposta com fonte' && item.agent === 'contratual'));
  });

  it('RF-020: resposta que cita diretriz não entregue nesta consulta não é exibida', async () => {
    const { ask } = setup({ json: { especialista: 'contratual' } }, (request) => (request.turn === 0 ? SEARCH('foro') : 'Aceitamos arbitragem em qualquer contrato [CT-99].'));
    const result = await ask('Aceitamos arbitragem?');
    assert.deepEqual(result, { answer: NOT_IN_MANUAL, grounded: false, specialist: 'contratual', citations: [] });
  });

  it('RF-020: resposta sem nenhuma citação, ou sem busca, vira a frase fixa', async () => {
    const noCitation = await setup({ json: { especialista: 'tributaria' } }, (request) => (request.turn === 0 ? SEARCH('honorários') : 'O escritório cobra R$ 900 por hora.')).ask('Quanto custa a hora?');
    assert.equal(noCitation.answer, NOT_IN_MANUAL);
    assert.equal(noCitation.grounded, false);

    const noSearch = await setup({ json: { especialista: 'contratual' } }, () => 'O teto é de doze meses [CT-01].').ask('Qual o teto?');
    assert.equal(noSearch.answer, NOT_IN_MANUAL, 'citar de memória uma diretriz que existe também não vale');
  });

  it('RF-020: a pergunta que o manual não responde recebe a frase fixa', async () => {
    const { ask, model } = setup({ json: { especialista: 'contratual' } }, (request) => (request.turn === 0 ? SEARCH('garantia de equipamentos') : NOT_IN_MANUAL));
    const result = await ask('Qual o prazo de garantia que exigimos para equipamentos?');
    assert.equal(result.answer, NOT_IN_MANUAL);
    assert.equal(result.grounded, false);
    assert.ok(model.requests.some((request) => caller(request) === 'consulta' && request.system.includes(`responda exatamente: "${NOT_IN_MANUAL}"`)));
  });

  it('RF-019: se o especialista escolhido não sustenta a resposta, o generalista tenta em todas as áreas', async () => {
    const { search, ask } = setup({ json: { especialista: 'contratual' } }, (request, who) => {
      if (request.turn === 0) return SEARCH('retenção na fonte gross-up');
      return who === 'geral' ? 'Não aceitamos gross-up: a contratante retém e paga o valor líquido [TB-02].' : NOT_IN_MANUAL;
    });
    const result = await ask('Podemos aceitar gross-up?');

    assert.equal(result.grounded, true);
    assert.equal(result.specialist, 'geral');
    assert.deepEqual(result.citations.map((item) => item.code), ['TB-02']);
    assert.deepEqual(search.calls.map((call) => call.area), ['contratual', undefined], 'primeiro na área, depois sem filtro');
  });

  it('RF-019: se o roteador falha ou escolhe "geral", responde o generalista', async () => {
    for (const route of [new Error('fora do ar'), { json: { especialista: 'geral' } }, { json: { especialista: 'inexistente' } }] as ScriptReply[]) {
      const { search, ask } = setup(route, (request) => (request.turn === 0 ? SEARCH('comunicação de incidentes vazamento') : 'Em até quarenta e oito horas da ciência [PD-02].'));
      const result = await ask('Em quanto tempo avisar de um vazamento?');
      assert.equal(result.specialist, 'geral');
      assert.equal(result.grounded, true);
      assert.deepEqual(search.calls.map((call) => call.area), [undefined]);
    }
  });

  it('RF-020: a conferência das citações é uma função pura', () => {
    const delivered = new Map([['CT-01', guideline('CT-01')], ['CT-03', guideline('CT-03')]]);
    assert.deepEqual(groundedCitations('Teto de doze meses [CT-01] e multa de três mensalidades [CT-03].', delivered)?.map((item) => item.code), ['CT-01', 'CT-03']);
    assert.equal(groundedCitations('Teto de doze meses [CT-01]; foro [CT-08].', delivered), null);
    assert.equal(groundedCitations('Teto de doze meses.', delivered), null);
    assert.equal(groundedCitations(`${NOT_IN_MANUAL} Mas veja [CT-01].`, delivered), null, 'a frase fixa prevalece');
    assert.equal(groundedCitations('', delivered), null);
  });
});
