/**
 * Criação de elementos sem innerHTML. Todo texto que vem do servidor (contrato, achados,
 * manual) entra como nó de texto: o contrato é escrito por terceiros e não pode virar HTML.
 */
export function h(tag, attrs = {}, ...children) {
  const element = document.createElement(tag);
  for (const [key, value] of Object.entries(attrs ?? {})) {
    if (value === null || value === undefined || value === false) continue;
    if (key === 'class') element.className = value;
    else if (key === 'dataset') Object.assign(element.dataset, value);
    else if (key.startsWith('on')) element.addEventListener(key.slice(2), value);
    else if (value === true) element.setAttribute(key, '');
    else element.setAttribute(key, String(value));
  }
  element.append(...children.flat().filter((child) => child !== null && child !== undefined && child !== false));
  return element;
}

export function replace(target, ...children) {
  target.replaceChildren(...children.flat().filter(Boolean));
}

/** Texto com parágrafos e **negrito**, como o das diretrizes do manual. */
export function rich(text) {
  return text.split(/\n\s*\n/).map((paragraph) =>
    h('p', {}, paragraph.split(/(\*\*[^*]+\*\*)/).map((part) => (part.startsWith('**') && part.endsWith('**') ? h('strong', {}, part.slice(2, -2)) : part))),
  );
}

export const SEVERITY = { alta: 'alta', media: 'média', baixa: 'baixa' };
export const STATUS = { em_andamento: 'em andamento', concluida: 'concluída', parcial: 'parcial', falhou: 'não concluída' };

export const chip = (kind, label) => h('span', { class: `chip chip-${kind}` }, label);
export const severityChip = (severity) => chip(`sev-${severity}`, `severidade ${SEVERITY[severity] ?? severity}`);
export const statusChip = (status) => chip(`status-${status}`, STATUS[status] ?? status);

export const dateTime = (iso) => new Date(iso).toLocaleString('pt-BR', { dateStyle: 'short', timeStyle: 'short' });
export const usd = (value) => `US$ ${Number(value).toFixed(4)}`;
export const seconds = (ms) => (ms >= 1000 ? `${(ms / 1000).toFixed(1)} s` : `${Math.round(ms)} ms`);

export function errorBox(error) {
  return h('p', { class: 'error', role: 'alert' }, error instanceof Error ? error.message : String(error));
}
