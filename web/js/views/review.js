import { api } from '../api.js';
import { chip, dateTime, errorBox, h, replace, rich, seconds, severityChip, statusChip, usd } from '../dom.js';

const STEP = { triagem: 'Triagem das cláusulas', especialistas: 'Especialistas', consolidacao: 'Consolidação', resumo: 'Resumo' };
const KIND = { etapa: 'etapa', modelo: 'modelo', ferramenta: 'ferramenta', recuperacao: 'recuperação', conferencia: 'conferência', erro: 'erro' };

/** Painel de andamento, alimentado pelo fluxo de eventos do servidor. */
function progressPanel(id, onDone) {
  const steps = h('ul', { class: 'progress' });
  const lines = new Map();
  const line = (key, label) => {
    if (!lines.has(key)) {
      const item = h('li', {}, label);
      lines.set(key, item);
      steps.append(item);
    }
    return lines.get(key);
  };
  const source = new EventSource(`/api/revisoes/${id}/eventos`);
  source.onmessage = (message) => {
    const update = JSON.parse(message.data);
    if (update.type === 'etapa') {
      line(update.step, STEP[update.step] ?? update.step).className = update.status === 'fim' ? 'done' : 'running';
    } else if (update.type === 'especialista') {
      const item = line(`esp:${update.id}`, update.name);
      item.className = `sub ${update.status === 'inicio' ? 'running' : update.status === 'fim' ? 'done' : 'failed'}`;
      if (update.status === 'fim') item.textContent = `${update.name}: ${update.findings} achado(s)`;
      if (update.status === 'falha') item.textContent = `${update.name}: falhou (${update.message})`;
    } else if (update.type === 'fim') {
      source.close();
      onDone();
    }
  };
  source.onerror = () => {
    source.close();
    onDone();
  };
  return { node: h('section', { class: 'card' }, h('h2', {}, 'Revisão em andamento'), steps), close: () => source.close() };
}

function findingCard(reviewId, finding, focusClause, refreshCounts) {
  const note = h('input', { type: 'text', value: finding.note, placeholder: 'Nota (opcional)', maxlength: 2000, 'aria-label': 'Nota do advogado' });
  const state = h('span', {});
  const feedback = h('span', {});
  const paint = () => replace(state, chip(`decision-${finding.decision}`, finding.decision));
  const decide = async (decision) => {
    replace(feedback);
    try {
      Object.assign(finding, await api.patch(`/api/revisoes/${reviewId}/achados/${finding.id}`, { decision, note: note.value }));
      note.value = finding.note;
      card.dataset.decision = finding.decision;
      paint();
      refreshCounts();
    } catch (error) {
      replace(feedback, errorBox(error));
    }
  };
  paint();

  const where =
    finding.kind === 'ausencia'
      ? h('p', { class: 'where' }, 'Cláusula obrigatória ausente do contrato.')
      : h('p', { class: 'where' }, h('button', { type: 'button', class: 'link', onclick: () => focusClause(finding.clause) }, finding.clause === 'preâmbulo' ? 'Preâmbulo' : `Cláusula ${finding.clause}`), h('q', {}, finding.excerpt));

  const card = h(
    'article',
    { class: 'card finding', dataset: { decision: finding.decision } },
    h('header', {}, h('h3', {}, `${finding.guideline} · ${finding.guidelineTitle}`), h('div', { class: 'chips' }, severityChip(finding.severity), chip('area', finding.specialist), state)),
    where,
    h('p', {}, h('strong', {}, 'Análise. '), finding.explanation),
    h('p', {}, h('strong', {}, 'Redação sugerida. '), finding.suggestion),
    h('details', {}, h('summary', {}, 'Diretriz do manual'), h('div', { class: 'guideline' }, rich(finding.guidelineText))),
    h(
      'div',
      { class: 'actions' },
      note,
      h('button', { type: 'button', class: 'primary', onclick: () => decide('aceito') }, 'Aceitar'),
      h('button', { type: 'button', onclick: () => decide('rejeitado') }, 'Rejeitar'),
      h('button', { type: 'button', class: 'link', onclick: () => decide('pendente') }, 'desfazer'),
      feedback,
    ),
  );
  return card;
}

function traceTable(events) {
  if (events.length === 0) return h('p', { class: 'empty' }, 'Sem eventos registrados.');
  const start = new Date(events[0].at).getTime();
  const describe = (event) => {
    const detail = event.detail ?? {};
    if (event.name === 'buscar_no_manual') return `"${detail.consulta}" → ${(detail.diretrizes ?? []).join(', ') || 'nada'}`;
    if (event.name === 'registrar_achado') return `${detail.diretriz} na cláusula ${detail.clausula || '(ausência)'}: ${detail.resultado}`;
    if (event.kind === 'recuperacao') return `cláusula ${detail.clausula} → ${(detail.diretrizes ?? []).join(', ') || 'nada'}`;
    if (event.name === 'achado reprovado') return `${detail.diretriz}: ${detail.motivo}`;
    if (event.kind === 'modelo') return (detail.ferramentas ?? []).length > 0 ? `chamou ${detail.ferramentas.join(', ')}` : `resposta final (${detail.parada || 'fim'})`;
    return Object.entries(detail).map(([key, value]) => `${key}: ${Array.isArray(value) ? value.join(', ') : value}`).join(' · ');
  };
  const rows = events.map((event) => {
    const tokens = event.kind === 'modelo' ? `${event.usage.inputTokens + event.usage.cacheReadTokens + event.usage.cacheWriteTokens} → ${event.usage.outputTokens}` : '';
    return h(
      'tr',
      { class: `kind-${event.kind}` },
      h('td', { class: 'num' }, `+${((new Date(event.at).getTime() - start) / 1000).toFixed(1)} s`),
      h('td', {}, event.agent),
      h('td', {}, KIND[event.kind] ?? event.kind),
      h('td', {}, event.name),
      h('td', { class: 'num' }, event.durationMs > 0 ? seconds(event.durationMs) : ''),
      h('td', { class: 'num' }, tokens),
      h('td', { class: 'num' }, event.costUsd > 0 ? `US$ ${event.costUsd.toFixed(5)}` : ''),
      h('td', {}, describe(event)),
    );
  });
  const head = ['Quando', 'Quem', 'Tipo', 'O quê', 'Duração', 'Tokens (entrada → saída)', 'Custo', 'Detalhe'];
  return h('div', { class: 'table-wrap' }, h('table', {}, h('thead', {}, h('tr', {}, head.map((label) => h('th', {}, label)))), h('tbody', {}, rows)));
}

export async function reviewView(id) {
  const root = h('div', {});
  let progress = null;

  const render = async () => {
    const review = await api.get(`/api/revisoes/${id}`);
    const header = h(
      'header',
      { class: 'page-head' },
      h('div', {}, h('a', { href: '#/', class: 'back' }, '← Revisões'), h('h1', {}, review.name), h('p', { class: 'meta' }, `${dateTime(review.createdAt)} · o escritório representa a ${review.party} · ${review.clauses.length} cláusulas`)),
      h('div', { class: 'chips' }, statusChip(review.status)),
    );

    if (review.status === 'em_andamento') {
      progress = progressPanel(id, () => render().catch((error) => replace(root, errorBox(error))));
      return replace(root, header, progress.node);
    }

    // ---- contrato, à direita
    const clauseNodes = new Map();
    const contract = h(
      'aside',
      { class: 'card contract' },
      h('h2', {}, 'Contrato'),
      review.clauses.map((clause) => {
        const node = h('section', { class: 'clause' }, h('h4', {}, clause.number === 'preâmbulo' ? 'Preâmbulo' : `Cláusula ${clause.number}`), h('pre', {}, clause.text));
        clauseNodes.set(clause.number, node);
        return node;
      }),
    );
    const focusClause = (number) => {
      for (const node of clauseNodes.values()) node.classList.remove('focus');
      const node = clauseNodes.get(number);
      node?.classList.add('focus');
      node?.scrollIntoView({ behavior: 'smooth', block: 'center' });
    };

    // ---- achados, à esquerda
    const counts = h('p', { class: 'meta' });
    const refreshCounts = () => {
      const total = (decision) => review.findings.filter((finding) => finding.decision === decision).length;
      counts.textContent = `${review.findings.length} achado(s): ${total('aceito')} aceito(s), ${total('rejeitado')} rejeitado(s), ${total('pendente')} a decidir.`;
    };
    refreshCounts();

    const notices = [
      review.status === 'falhou' && errorBox(review.error || 'A revisão não foi concluída: nenhum especialista terminou.'),
      review.failures.length > 0 &&
        h('p', { class: 'warning' }, `Revisão parcial. Não concluíram: ${review.failures.map((failure) => `${failure.specialist} (${failure.message})`).join('; ')}. Os pontos dessas áreas não foram verificados.`),
      review.triageFallback && h('p', { class: 'warning' }, 'A triagem falhou, e todas as cláusulas foram enviadas a todos os especialistas.'),
    ];

    const findings =
      review.findings.length > 0
        ? review.findings.map((finding) => findingCard(id, finding, focusClause, refreshCounts))
        : h('p', { class: 'empty' }, review.status === 'falhou' ? '' : 'Nenhum ponto de atenção em relação ao manual.');

    const tracePanel = h('div', {});
    const traceDetails = h(
      'details',
      {
        class: 'card',
        ontoggle: async () => {
          if (!traceDetails.open || tracePanel.childElementCount > 0) return;
          try {
            replace(tracePanel, traceTable((await api.get(`/api/revisoes/${id}/rastro`)).events));
          } catch (error) {
            replace(tracePanel, errorBox(error));
          }
        },
      },
      h('summary', {}, `Rastro da execução · ${review.modelCalls} chamadas ao modelo · ${usd(review.costUsd)} · ${review.rejected} registro(s) reprovado(s) pela conferência`),
      tracePanel,
    );

    replace(
      root,
      header,
      notices,
      h('section', { class: 'card summary' }, h('h2', {}, 'Resumo'), h('p', {}, review.summary), h('a', { class: 'button', href: `/api/revisoes/${id}/relatorio.md`, download: `revisao-${id}.md` }, 'Exportar relatório (.md)')),
      h('div', { class: 'review-grid' }, h('section', {}, h('h2', {}, 'Pontos de atenção'), counts, findings), contract),
      traceDetails,
    );
  };

  await render();
  return { node: root, cleanup: () => progress?.close() };
}
