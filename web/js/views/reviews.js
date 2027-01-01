import { api } from '../api.js';
import { chip, dateTime, errorBox, h, replace, statusChip, usd } from '../dom.js';

function reviewRow(review) {
  const counts = [
    review.findings.alta > 0 && chip('sev-alta', `${review.findings.alta} alta`),
    review.findings.media > 0 && chip('sev-media', `${review.findings.media} média`),
    review.findings.baixa > 0 && chip('sev-baixa', `${review.findings.baixa} baixa`),
  ].filter(Boolean);
  return h(
    'a',
    { class: 'row', href: `#/revisao/${review.id}` },
    h('div', {}, h('strong', {}, review.name), h('small', {}, `${dateTime(review.createdAt)} · representa a ${review.party} · ${usd(review.costUsd)}`)),
    h('div', { class: 'chips' }, statusChip(review.status), counts, review.pending > 0 && chip('pending', `${review.pending} a decidir`)),
  );
}

function newReviewForm() {
  const feedback = h('div', {});
  const file = h('input', { type: 'file', name: 'file', accept: '.txt,.md,.docx,.pdf' });
  const text = h('textarea', { name: 'text', rows: 10, placeholder: 'Cole aqui o texto do contrato…' });
  const name = h('input', { type: 'text', name: 'name', placeholder: 'Nome da revisão (opcional)', maxlength: 200 });
  const button = h('button', { type: 'submit', class: 'primary' }, 'Revisar contrato');

  const form = h(
    'form',
    {
      class: 'card form',
      onsubmit: async (event) => {
        event.preventDefault();
        const party = form.querySelector('input[name=party]:checked')?.value;
        button.disabled = true;
        replace(feedback);
        try {
          let created;
          if (file.files.length > 0) {
            const data = new FormData();
            if (party) data.append('party', party);
            if (name.value.trim()) data.append('name', name.value.trim());
            data.append('file', file.files[0]);
            created = await api.upload('/api/revisoes', data);
          } else {
            created = await api.post('/api/revisoes', { party, name: name.value.trim() || undefined, text: text.value });
          }
          location.hash = `#/revisao/${created.id}`;
        } catch (error) {
          replace(feedback, errorBox(error));
          button.disabled = false;
        }
      },
    },
    h('h2', {}, 'Nova revisão'),
    name,
    h(
      'fieldset',
      {},
      h('legend', {}, 'O escritório representa a'),
      h('label', {}, h('input', { type: 'radio', name: 'party', value: 'contratante', checked: true }), ' contratante'),
      h('label', {}, h('input', { type: 'radio', name: 'party', value: 'contratada' }), ' contratada'),
    ),
    h('label', { class: 'stack' }, 'Arquivo do contrato (.txt, .md, .docx ou .pdf)', file),
    h('label', { class: 'stack' }, 'ou o texto', text),
    h('p', { class: 'hint' }, 'O texto das cláusulas é enviado à API do modelo para análise. Os vetores e os dados ficam nesta máquina.'),
    button,
    feedback,
  );
  return form;
}

export async function reviewsView() {
  const { reviews } = await api.get('/api/revisoes');
  const list = reviews.length > 0 ? reviews.map(reviewRow) : h('p', { class: 'empty' }, 'Nenhuma revisão ainda. Envie um contrato ao lado; há exemplos na pasta exemplos/ do projeto.');
  return { node: h('div', { class: 'columns' }, newReviewForm(), h('section', {}, h('h2', {}, 'Revisões'), h('div', { class: 'list' }, list))) };
}
