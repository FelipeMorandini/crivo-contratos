import { api } from './api.js';
import { errorBox, replace } from './dom.js';
import { askView } from './views/ask.js';
import { manualView } from './views/manual.js';
import { reviewView } from './views/review.js';
import { reviewsView } from './views/reviews.js';

const view = document.getElementById('view');
let cleanup = null;

const ROUTES = [
  { pattern: /^#\/revisao\/([^/]+)$/, nav: 'revisoes', render: (match) => reviewView(match[1]) },
  { pattern: /^#\/consulta$/, nav: 'consulta', render: () => askView() },
  { pattern: /^#\/manual$/, nav: 'manual', render: () => manualView() },
  { pattern: /^(#\/?)?$/, nav: 'revisoes', render: () => reviewsView() },
];

async function route() {
  // Cada tela pode devolver uma função de limpeza (fechar o fluxo de eventos, por exemplo).
  cleanup?.();
  cleanup = null;
  const hash = location.hash || '#/';
  const found = ROUTES.map((item) => ({ item, match: item.pattern.exec(hash) })).find((candidate) => candidate.match);
  for (const link of document.querySelectorAll('nav a')) link.classList.toggle('active', link.dataset.route === found?.item.nav);
  if (!found) return replace(view, errorBox('Página não encontrada.'));
  try {
    const rendered = await found.item.render(found.match);
    replace(view, rendered.node);
    cleanup = rendered.cleanup ?? null;
  } catch (error) {
    replace(view, errorBox(error));
  }
}

async function readiness() {
  const badge = document.getElementById('readiness');
  try {
    const state = await api.ready();
    badge.textContent = state.ready ? `pronto · ${state.indexed} diretrizes indexadas` : `não está pronto: ${state.problems.join('; ')}`;
    badge.className = `readiness ${state.ready ? 'ok' : 'bad'}`;
  } catch {
    badge.textContent = 'servidor inacessível';
    badge.className = 'readiness bad';
  }
}

window.addEventListener('hashchange', route);
window.addEventListener('crivo:indexed', readiness);
route();
readiness();
