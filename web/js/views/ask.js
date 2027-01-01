import { api } from '../api.js';
import { chip, dateTime, errorBox, h, replace, rich } from '../dom.js';

function answerCard(record) {
  return h(
    'article',
    { class: 'card' },
    h('p', { class: 'question' }, record.question),
    h('p', {}, record.answer),
    h('div', { class: 'chips' }, chip(record.grounded ? 'status-concluida' : 'status-falhou', record.grounded ? 'com fonte conferida' : 'fora do manual'), chip('area', `respondeu: ${record.specialist}`), h('small', {}, dateTime(record.createdAt))),
    record.citations.map((item) => h('details', { class: 'guideline-item' }, h('summary', {}, h('strong', {}, item.code), ` · ${item.title}`), h('div', { class: 'guideline' }, rich(item.text)))),
  );
}

export async function askView() {
  const { questions } = await api.get('/api/consultas');
  const history = h('div', {}, questions.map(answerCard));
  const feedback = h('div', {});
  const input = h('input', { type: 'text', placeholder: 'Ex.: Qual o teto de responsabilidade que aceitamos quando representamos a contratante?', maxlength: 1000, 'aria-label': 'Pergunta' });
  const button = h('button', { type: 'submit', class: 'primary' }, 'Perguntar');
  const form = h(
    'form',
    {
      class: 'inline',
      onsubmit: async (event) => {
        event.preventDefault();
        button.disabled = true;
        replace(feedback, h('p', { class: 'meta' }, 'Consultando o manual…'));
        try {
          history.prepend(answerCard(await api.post('/api/consultas', { question: input.value })));
          input.value = '';
          replace(feedback);
        } catch (error) {
          replace(feedback, errorBox(error));
        } finally {
          button.disabled = false;
        }
      },
    },
    input,
    button,
  );
  return {
    node: h(
      'div',
      {},
      h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Consulta ao manual'), h('p', { class: 'meta' }, 'A resposta só aparece se citar diretrizes que foram de fato recuperadas do manual. O que o manual não trata recebe uma frase fixa.'))),
      h('section', { class: 'card' }, form, feedback),
      history,
    ),
  };
}
