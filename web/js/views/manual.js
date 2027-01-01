import { api } from '../api.js';
import { chip, errorBox, h, replace, rich, severityChip } from '../dom.js';

function guidelineItem(guideline, score) {
  return h(
    'details',
    { class: 'guideline-item' },
    h('summary', {}, h('strong', {}, guideline.code), ` · ${guideline.title} `, severityChip(guideline.severity), guideline.mandatory && chip('mandatory', 'obrigatória'), score !== undefined && h('small', {}, ` pontuação ${score.toFixed(3)}`)),
    h('div', { class: 'guideline' }, rich(guideline.text)),
  );
}

export async function manualView() {
  const [{ documents, indexed }, { specialists }] = await Promise.all([api.get('/api/manual'), api.get('/api/especialistas')]);

  // ---- busca
  const results = h('div', {});
  const query = h('input', { type: 'search', placeholder: 'Ex.: multa por rescisão antecipada', 'aria-label': 'Buscar no manual' });
  const area = h('select', { 'aria-label': 'Área' }, h('option', { value: '' }, 'todas as áreas'), documents.map((doc) => h('option', { value: doc.area }, doc.area)));
  const searchForm = h(
    'form',
    {
      class: 'inline',
      onsubmit: async (event) => {
        event.preventDefault();
        try {
          const params = new URLSearchParams({ q: query.value });
          if (area.value) params.set('area', area.value);
          const { hits } = await api.get(`/api/manual/busca?${params}`);
          replace(results, hits.length > 0 ? hits.map((hit) => guidelineItem(hit.guideline, hit.score)) : h('p', { class: 'empty' }, 'Nenhuma diretriz encontrada.'));
        } catch (error) {
          replace(results, errorBox(error));
        }
      },
    },
    query,
    area,
    h('button', { type: 'submit', class: 'primary' }, 'Buscar'),
  );

  // ---- indexação
  const status = h('p', { class: 'meta' }, `${indexed} diretrizes indexadas no banco vetorial.`);
  const indexFeedback = h('div', {});
  const indexButton = h(
    'button',
    {
      type: 'button',
      onclick: async () => {
        indexButton.disabled = true;
        replace(indexFeedback);
        try {
          const report = await api.post('/api/manual/indexar');
          const byArea = Object.entries(report.byArea).map(([name, total]) => `${name}: ${total}`).join(', ');
          status.textContent = `${report.indexed} diretrizes indexadas agora (${byArea}); ${report.removed} removida(s) por terem saído do manual. Recarregue a página para ver o texto atualizado.`;
          window.dispatchEvent(new Event('crivo:indexed'));
        } catch (error) {
          const issues = (error.issues ?? []).map((issue) => h('li', {}, `${issue.file}${issue.guideline ? ` (${issue.guideline})` : ''}: ${issue.problem}`));
          replace(indexFeedback, errorBox(error), issues.length > 0 && h('ul', { class: 'error' }, issues));
        } finally {
          indexButton.disabled = false;
        }
      },
    },
    'Validar e indexar de novo',
  );

  const docs = documents.map((doc) =>
    h('section', { class: 'card' }, h('h3', {}, doc.title), h('p', { class: 'meta' }, `área ${doc.area} · versão ${doc.version} · vigente desde ${doc.effective.split('-').reverse().join('/')} · ${doc.file}`), doc.guidelines.map((guideline) => guidelineItem(guideline))),
  );

  const team = h('section', { class: 'card' }, h('h2', {}, 'Especialistas'), specialists.map((item) => h('p', {}, h('strong', {}, item.name), ` (área ${item.area}). ${item.description}`)));

  return {
    node: h(
      'div',
      {},
      h('header', { class: 'page-head' }, h('div', {}, h('h1', {}, 'Manual do escritório'), h('p', { class: 'meta' }, 'As diretrizes ficam em arquivos Markdown na pasta manual/. Depois de editar, valide e indexe.'))),
      h('section', { class: 'card' }, h('h2', {}, 'Buscar diretrizes'), h('p', { class: 'hint' }, 'A mesma busca que os especialistas usam: por significado e por palavras-chave.'), searchForm, results),
      h('section', { class: 'card' }, h('h2', {}, 'Índice'), status, indexButton, indexFeedback),
      team,
      docs,
    ),
  };
}
