import { BUCKETS, KINDS, ORIGINS, STATUSES, button, escapeHtml as e, external, formatMinutes, icon, moduleFor, options } from './components.js';

export function createEditors(dialog, readState, currentModule, announce) {
  let returnFocus;
  function open(title, content) {
    if (!dialog.open) returnFocus = document.activeElement;
    dialog.innerHTML = `<div class="dialog-header"><h2 id="dialog-title">${e(title)}</h2>
      ${button('close-dialog', '', { glyph: 'close', variant: 'icon-button', extra: 'aria-label="Fechar"' })}</div>${content}`;
    if (!dialog.open) dialog.showModal();
    const first = dialog.querySelector('[autofocus]') ?? dialog.querySelector('input, select, a');
    first?.focus();
  }

  dialog.addEventListener('click', event => { if (event.target === dialog) dialog.close(); });
  dialog.addEventListener('close', () => {
    if (returnFocus?.isConnected) returnFocus.focus();
    else document.querySelector('#main')?.focus({ preventScroll: true });
  });

  function taskEditor(task, add = {}) {
    const state = readState();
    const objective = state.objectives.find(row => row.id === (task?.objective_id ?? add.objectiveId));
    const bucket = task?.bucket ?? add.bucket ?? 'backlog';
    const allowed = task ? BUCKETS : BUCKETS.filter(([id]) => id !== 'done');
    open(task ? 'Editar tarefa' : 'Nova tarefa', `<form id="task-form" class="fields dialog-form" data-id="${e(task?.id)}" data-objective="${e(objective?.id)}">
      ${task?.deferrals >= 3 ? `<div class="notice">${icon('alert', 17)} Já foi adiada ${task.deferrals} vezes. Use o checklist para quebrar em etapas ou ajuste a estimativa.</div>` : ''}
      <label>Título<input name="title" maxlength="120" required autofocus value="${e(task?.title ?? objective?.title)}"></label>
      <div class="fields compact"><label>Tipo<select name="kind">${options(KINDS, task?.kind ?? 'study')}</select></label>
      <label>Origem<select name="origin">${options(ORIGINS, task?.origin ?? objective?.origin ?? 'pessoal')}</select></label></div>
      <div class="fields compact"><label>Coluna<select name="bucket">${options(allowed, bucket)}</select></label>
      <label>Estimativa em minutos<input type="number" name="minutes" min="5" max="1440" value="${task?.minutes ?? objective?.minutes ?? 30}" required></label></div>
      ${objective ? `<p class="form-context">Objetivo: ${e(objective.title)} · ${external(objective.url ?? state.sources[objective.origin], 'Abrir material')}</p>` : ''}
      <fieldset><legend>Checklist</legend><div id="checklist">${(task?.checklist ?? []).map(checklistLine).join('')}</div>
        ${button('check-add', 'Adicionar item', { glyph: 'plus', variant: 'ghost' })}</fieldset>
      <p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">${task ? button('discard', 'Descartar tarefa', { variant: 'danger-quiet', id: task.id }) : ''}
      <button type="submit" class="btn primary">${task ? 'Salvar tarefa' : 'Criar tarefa'}</button></div></form>`);
  }

  function goalEditor(goal) {
    const state = readState();
    const types = [['objectives', 'Quantidade de objetivos'], ['module', 'Concluir um módulo'], ['delivery', 'Entrega']];
    open(goal ? 'Editar meta' : 'Nova meta', `<form id="goal-form" class="fields dialog-form" data-id="${e(goal?.id)}">
      <label>Título<input name="title" maxlength="120" required autofocus value="${e(goal?.title)}"></label>
      <div class="fields compact"><label>Tipo<select name="kind">${options(types, goal?.kind ?? 'objectives')}</select></label>
      <label>Prazo<input name="due" type="date" required value="${e(goal?.due_day ?? state.tomorrow)}"></label></div>
      <label data-for-kind="objectives">Quantidade de objetivos<input name="target" type="number" min="1" max="500" value="${goal?.kind === 'objectives' ? goal.target : 5}"></label>
      <label data-for-kind="module">Módulo<select name="moduleId">${options(state.modules.map(row => [row.id, row.title]), goal?.module_id ?? currentModule())}</select></label>
      <p class="form-context" data-for-kind="delivery">Quando a entrega estiver pronta, marque a meta como entregue.</p>
      ${goal && !goal.active ? '<label class="toggle"><input name="reactivate" type="checkbox"> Reativar meta</label>' : ''}
      <p class="form-error" role="alert" hidden></p>
      <div class="dialog-actions">${goal?.active ? button('archive-goal', 'Arquivar', { id: goal.id, variant: 'danger-quiet' }) : ''}
      <button type="submit" class="btn primary">${goal ? 'Salvar meta' : 'Criar meta'}</button></div></form>`);
    syncGoalFields(dialog.querySelector('form'));
  }

  function objective(row) {
    const state = readState();
    const module = moduleFor(state, row.module_id);
    const parentIds = state.dependencies.filter(link => link.objective_id === row.id).map(link => link.requires_id);
    const parents = state.objectives.filter(item => parentIds.includes(item.id));
    const ids = state.objectiveResources.filter(link => link.objective_id === row.id).map(link => link.resource_id);
    const resources = state.resources.filter(item => ids.includes(item.id));
    open(row.title, `<div class="dialog-form objective-detail">
      <p class="form-context">${e(module.title)} · ${e(row.id.toUpperCase())} · ${formatMinutes(row.minutes)}</p><p>${e(row.description)}</p>
      <p>${external(row.url ?? state.sources[row.origin], row.url ? 'Abrir objetivo na Trilha' : row.origin === 'trilha' ? 'Abrir índice da Trilha' : 'Abrir roadmap.sh')}</p>
      ${parents.length ? `<div class="detail-section"><h3>Pré-requisitos</h3><div class="dependency-parents">${parents.map(parent => button('objective', parent.title, { id: parent.id, variant: 'chip' })).join('')}</div></div>` : ''}
      <form id="objective-form" class="fields" data-id="${e(row.id)}">
        <div class="fields compact"><label>Status<select name="status">${options(STATUSES, row.status)}</select></label>
        <label id="confidence-field"${row.status !== 'known' ? ' hidden' : ''}>Confiança<select name="confidence">
        ${options([['1','1 · Preciso revisar'], ['2','2 · Consigo aplicar'], ['3','3 · Consigo explicar']], String(row.confidence ?? 1))}</select></label></div>
        <p class="form-error" role="alert" hidden></p>
        <div class="dialog-actions">${button('task-from-objective', 'Criar tarefa', { id: row.id, glyph: 'plus' })}<button type="submit" class="btn primary">Salvar status</button></div>
      </form>${resourceList(resources)}</div>`);
  }

  function search() {
    open('Buscar no Rota', `<div class="dialog-form"><label class="search-field">${icon('search', 19)}<input id="search-query" type="search" autofocus placeholder="Tarefa ou objetivo" aria-label="Buscar tarefa ou objetivo"></label>
      <div id="search-results" aria-live="polite"></div></div>`);
    updateSearch('');
  }

  function updateSearch(query) {
    const state = readState();
    const normalized = value => value.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    const term = normalized(query.trim());
    const matches = [
      ...state.tasks.map(row => ({ ...row, type: 'Tarefa', action: 'edit-task' })),
      ...(term ? state.objectives.map(row => ({ ...row, type: 'Objetivo', action: 'objective' })) : [])
    ].filter(row => normalized(`${row.title} ${row.id}`).includes(term)).slice(0, 12);
    dialog.querySelector('#search-results').innerHTML = matches.length ? `<ul class="search-results">${matches.map(row =>
      `<li><button type="button" class="row-name" data-action="${row.action}" data-id="${e(row.id)}"><strong>${e(row.title)}</strong><small>${row.type}</small></button></li>`
    ).join('')}</ul>` : '<p class="inside-empty">Nenhum resultado. Tente um termo mais curto.</p>';
  }

  function addChecklist() {
    const list = dialog.querySelector('#checklist');
    if (list.children.length >= 30) return announce('Limite de 30 itens por checklist.');
    list.insertAdjacentHTML('beforeend', checklistLine());
    list.lastElementChild.querySelector('input[type="text"]').focus();
  }

  function confirmDiscard(id) {
    open('Descartar tarefa?', `<div class="dialog-form"><p>A tarefa sai do quadro. Seu histórico mantém o registro.</p>
      <div class="dialog-actions">${button('edit-task', 'Voltar', { id, variant: 'ghost' })}
      ${button('confirm-discard', 'Descartar tarefa', { id, variant: 'danger' })}</div></div>`);
  }

  return { task: taskEditor, goal: goalEditor, objective, search, updateSearch, addChecklist, confirmDiscard };
}

function resourceList(resources) {
  if (!resources.length) return '';
  return `<div class="detail-section"><h3>Materiais complementares</h3><ul class="resource-list">${resources.map(resource =>
    `<li>${external(resource.url, resource.title)}<small>${e(resource.format)} · ${e(resource.language)} · ${e(resource.cost)} · Indicação: ${e(resource.signal)}</small>
      <p>${e(resource.note)}</p></li>`).join('')}</ul></div>`;
}

function checklistLine(item = {}) {
  return `<div class="checklist-line"><input type="checkbox" aria-label="Item concluído"${item.done ? ' checked' : ''}>
    <input type="text" aria-label="Descrição do item" value="${e(item.text)}" maxlength="150" placeholder="Etapa do estudo">
    ${button('check-remove', '', { glyph: 'close', variant: 'icon-button', extra: 'aria-label="Remover item"' })}</div>`;
}

export function syncGoalFields(form) {
  for (const field of form.querySelectorAll('[data-for-kind]')) field.hidden = field.dataset.forKind !== form.elements.kind.value;
}

export function taskPayload(form, values) {
  const checklist = [...form.querySelectorAll('.checklist-line')].map(row => ({
    done: row.querySelector('input[type="checkbox"]').checked, text: row.querySelector('input[type="text"]').value.trim()
  })).filter(row => row.text);
  return { action: 'task.save', id: form.dataset.id, objectiveId: form.dataset.objective || null,
    title: values.title, kind: values.kind, origin: values.origin, bucket: values.bucket,
    minutes: Number(values.minutes), checklist };
}
