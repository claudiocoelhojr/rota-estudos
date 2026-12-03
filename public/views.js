import {
  BUCKETS, KINDS, STATUSES, WEEKDAYS, button, contextLabel, dateLabel, empty, escapeHtml as e,
  external, formatMinutes, icon, label, meter, moduleFor, number, objectiveFor, offsetDate, studyTasks
} from './components.js';
import { renderStudyPlan, renderTrailTabs } from './study-plan.js';

const GOAL_KIND = { objectives: 'Objetivos concluídos', module: 'Módulo', delivery: 'Entrega' };

export function pageHeader(title, subtitle, actions = '', kicker = '') {
  return `<header class="page-header"><div>${kicker ? `<p class="page-date">${kicker}</p>` : ''}<h1>${title}</h1>
    <p class="page-subtitle">${subtitle}</p></div>${actions && `<div class="page-actions">${actions}</div>`}</header>`;
}

export function todayView(state) {
  const tasks = studyTasks(state);
  const task = tasks[0];
  const date = dateLabel(state.day, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const canPull = state.tasks.some(row => row.bucket === 'backlog');
  const due = tasks.filter(row => row.planned_day && row.planned_day < state.day).length;
  return pageHeader('Hoje', 'Seu plano de estudos de Engenharia de Dados.',
    button('new-task', 'Nova tarefa', { glyph: 'plus', variant: 'primary' }), e(date))
    + `<div class="today-layout"><section class="today-main" aria-label="Plano do dia">
      ${task ? firstTask(state, task) : `<div class="focus-panel focus-empty">${empty('Seu dia está livre', 'Escolha o que estudar agora e organize o restante no quadro.',
        canPull ? button('pull-backlog', 'Puxar 2 do backlog', { glyph: 'plus', variant: 'primary' }) : button('new-task', 'Criar tarefa', { glyph: 'plus', variant: 'primary' }))}</div>`}
      <section class="panel agenda">
        <div class="panel-heading"><div><h2>Plano do dia</h2><p>${tasks.length} ${tasks.length === 1 ? 'tarefa' : 'tarefas'} · ${formatMinutes(tasks.reduce((sum, row) => sum + row.minutes, 0))}${due ? ` · ${due} em atraso` : ''}</p></div>
          <a class="text-link" href="#quadro">Ver quadro ${icon('arrow', 16)}</a></div>
        ${tasks.length ? `<ol class="agenda-list">${tasks.map(row => taskRow(state, row)).join('')}</ol>` : '<p class="inside-empty">As tarefas que você planejar para hoje aparecem aqui.</p>'}
      </section>
      ${completedToday(state)}
    </section><aside class="today-side" aria-label="Resumo de estudos">${weekPanel(state)}${activeGoalPanel(state)}${shortcutPanel()}</aside></div>`;
}

function firstTask(state, task) {
  const objective = objectiveFor(state, task);
  const late = task.planned_day && task.planned_day < state.day;
  return `<section class="focus-panel" aria-label="Próxima ação">
    <div class="focus-copy">
      <p class="focus-label"><span class="focus-node"></span>${task.bucket === 'focus' ? 'Em foco' : 'Próxima ação'}</p>
      <h2>${e(task.title)}</h2>
      <p class="focus-meta">${e(contextLabel(state, task))}<b aria-hidden="true"></b>${icon('clock', 16)} ${formatMinutes(task.minutes)}${late ? '<span class="pill warning">Em atraso</span>' : ''}</p>
      <div class="focus-actions">
        ${task.bucket === 'focus'
          ? button('complete', 'Concluir tarefa', { glyph: 'check', variant: 'primary', id: task.id })
          : button('focus', 'Iniciar foco', { glyph: 'play', variant: 'primary', id: task.id })}
        ${objective ? external(objective.url ?? state.sources[objective.origin], 'Abrir material') : button('edit-task', 'Ver tarefa', { id: task.id, variant: 'ghost' })}
      </div>
    </div><div class="focus-graphic" aria-hidden="true"><i></i><i></i><i></i><i></i><i></i></div>
  </section>`;
}

function taskRow(state, task) {
  const title = e(task.title);
  const late = task.planned_day && task.planned_day < state.day;
  const checklist = task.checklist.length ? ` · ${task.checklist.filter(item => item.done).length}/${task.checklist.length} itens` : '';
  return `<li class="agenda-row">
    ${button('complete', '', { id: task.id, variant: 'check-button', glyph: 'check', extra: `aria-label="Concluir ${title}" title="Concluir tarefa"` })}
    <button type="button" class="row-name" data-action="edit-task" data-id="${e(task.id)}"><strong>${title}</strong>
      <small>${e(contextLabel(state, task))} · ${e(label(KINDS, task.kind))}${checklist}</small></button>
    <div class="task-time">${icon('clock', 15)} ${formatMinutes(task.minutes)}</div>
    <div class="row-actions">
      ${late ? '<span class="pill warning">Em atraso</span>' : ''}
      ${button('defer', '', { id: task.id, variant: 'icon-button', glyph: 'calendar', extra: `aria-label="Adiar ${title} para amanhã" title="Adiar para amanhã"` })}
    </div>
    ${task.deferrals >= 3 ? `<p class="defer-note">${icon('alert', 14)} Adiada ${task.deferrals} vezes. Quebre em etapas, reduza o tempo ou descarte.</p>` : ''}
  </li>`;
}

function completedToday(state) {
  const tasks = state.tasks.filter(row => row.completed_day === state.day);
  if (!tasks.length) return '';
  return `<section class="panel done-panel"><div class="panel-heading"><div><h2>Concluídas hoje</h2><p>${tasks.length} ${tasks.length === 1 ? 'tarefa' : 'tarefas'}</p></div></div>
    <ul class="done-list">${tasks.map(task => `<li>${icon('check', 17)}<span>${e(task.title)}</span>${button('reopen', 'Reabrir', { id: task.id, variant: 'ghost' })}</li>`).join('')}</ul></section>`;
}

function weekPanel(state) {
  const target = state.settings.weekly_target;
  const done = state.week.objectivesDone;
  const week = `${dateLabel(state.week.start, { day: 'numeric' })} a ${dateLabel(state.week.end)}`;
  return `<section class="panel week-panel"><div class="panel-heading"><div><h2>Meta da semana</h2><p>${week}</p></div><span class="panel-icon">${icon('goals', 19)}</span></div>
    <div class="week-count"><strong>${done}<span> / ${target}</span></strong><small>objetivos concluídos</small></div>
    ${meter(done, target, `${done} de ${target} objetivos concluídos`)}
    <div class="week-days">${WEEKDAYS.map((day, index) => {
      const date = offsetDate(state.week.start, index);
      const count = state.activity[date] ?? 0;
      return `<span class="${date === state.day ? 'is-today' : ''}${count ? ' studied' : ''}" title="${day}: ${count} tarefas concluídas">${day.slice(0, 3)}</span>`;
    }).join('')}</div>
    <dl class="week-facts"><div><dt>Tarefas concluídas</dt><dd>${state.week.completedTasks}</dd></div>
      <div><dt>Tempo planejado</dt><dd>${formatMinutes(state.week.plannedMinutes)} / ${formatMinutes(state.capacity)}</dd></div></dl>
    ${state.week.plannedMinutes > state.capacity ? '<p class="notice inline">O plano passa da disponibilidade semanal.</p>' : ''}
  </section>`;
}

function activeGoalPanel(state) {
  const goal = state.goals.find(row => row.active && row.percent < 100);
  return `<section class="panel mini-goal"><div class="panel-heading"><div><h2>Meta ativa</h2></div><span class="panel-icon">${icon('trail', 18)}</span></div>
    ${goal ? `<p class="mini-title">${e(goal.title)}</p><div class="mini-meta"><span>Até ${dateLabel(goal.due_day)}</span><strong>${goal.percent}%</strong></div>
      ${meter(goal.percent, 100, `Meta ${goal.percent}% concluída`)}` : '<p class="inside-empty">Crie uma meta com prazo para acompanhar a evolução.</p>'}
    <a class="text-link" href="#metas">${goal ? 'Ver metas' : 'Abrir metas'} ${icon('arrow', 16)}</a></section>`;
}

function shortcutPanel() {
  return `<section class="shortcut-panel"><span>Atalhos</span><span><kbd>N</kbd> Nova tarefa</span><span><kbd>/</kbd> Buscar</span></section>`;
}

export function boardView(state) {
  return pageHeader('Quadro', 'Organize as próximas tarefas e acompanhe o que já terminou.',
    button('new-task', 'Nova tarefa', { glyph: 'plus', variant: 'primary' }))
    + `<div class="board-bar"><span>${state.tasks.length} tarefas no quadro</span><span>${icon('grip', 15)} Arraste pelo botão de mover ou use Enter e as setas</span></div>
    <div class="board-grid" aria-label="Quadro de tarefas">${BUCKETS.map(([id, name]) => boardColumn(state, id, name)).join('')}</div>`;
}

function boardColumn(state, id, name) {
  const tasks = state.tasks.filter(row => row.bucket === id);
  return `<section class="board-column" data-column="${id}" aria-labelledby="column-${id}">
    <div class="column-head"><div><i class="column-dot ${id}"></i><h2 id="column-${id}">${name}</h2><span>${tasks.length}</span></div>
      ${id !== 'done' ? button('new-task', '', { glyph: 'plus', variant: 'icon-button', extra: `data-bucket="${id}" aria-label="Nova tarefa em ${name}"` }) : ''}</div>
    <div class="column-drop">${tasks.length ? tasks.map(row => boardCard(state, row)).join('') : '<p class="empty-column">Nenhuma tarefa</p>'}</div></section>`;
}

function boardCard(state, task) {
  const late = task.planned_day && task.planned_day < state.day && task.bucket !== 'done';
  const checkCount = task.checklist.filter(row => row.done).length;
  return `<article class="board-card" data-card="${e(task.id)}">
    <div class="board-card-top"><span class="pill">${e(contextLabel(state, task))}</span>
      <button class="btn drag-handle" type="button" data-drag="${e(task.id)}" aria-label="Mover ${e(task.title)}" title="Mover tarefa">${icon('grip', 18)}</button></div>
    <button type="button" class="board-title" data-action="edit-task" data-id="${e(task.id)}">${e(task.title)}</button>
    <div class="board-meta"><span>${icon('clock', 14)} ${formatMinutes(task.minutes)}</span>${task.checklist.length ? `<span>${icon('check', 14)} ${checkCount}/${task.checklist.length}</span>` : ''}</div>
    ${task.planned_day && task.bucket !== 'done' ? `<p class="card-date${late ? ' overdue' : ''}">${icon('calendar', 14)} ${late ? 'Atrasada · ' : ''}${dateLabel(task.planned_day)}</p>` : ''}
    ${task.deferrals >= 3 ? `<p class="card-alert">${icon('alert', 14)} ${task.deferrals} adiamentos</p>` : ''}
  </article>`;
}

export function trailView(state, ui) {
  if (ui.trailSource !== 'catalog') {
    return pageHeader('Trilha', 'Plano de Ação de 6 a 12 Meses para Engenheiro de Dados', '<a class="text-link" href="/study-plan.json" download>Baixar JSON do plano</a>')
      + renderTrailTabs(false) + renderStudyPlan(state, ui);
  }
  const groups = state.modules.map(module => {
    const items = state.objectives.filter(row => row.module_id === module.id);
    return { ...module, done: items.filter(row => ['done', 'known'].includes(row.status)).length, count: items.length };
  });
  const module = groups.find(row => row.id === ui.module) ?? groups[0];
  const current = state.objectives.filter(row => row.module_id === module.id);
  const count = state.objectives.filter(row => ['done', 'known'].includes(row.status)).length;
  const menu = groups.map(row => `<button type="button" data-action="module" data-id="${e(row.id)}"
    class="module-nav${row.id === module.id ? ' is-active' : ''}" aria-pressed="${row.id === module.id}"><span>${e(row.title)}</span><small>${row.done}/${row.count}</small></button>`).join('');
  return pageHeader('Trilha', 'Objetivos, pré-requisitos e materiais para orientar seus estudos.',
    external(state.sources.trilha, 'Abrir Trilha do Arthur'))
    + renderTrailTabs(true)
    + `<div class="trail-intro panel"><div><strong>${count} de ${state.objectives.length}</strong><span> objetivos concluídos ou já dominados</span></div>
      ${meter(count, state.objectives.length, 'Avanço na trilha')}</div>
    <div class="trail-layout"><aside class="panel module-list" aria-label="Módulos">${menu}</aside>
    <section class="panel module-panel"><div class="panel-heading"><div><h2>${e(module.title)}</h2><p>${e(module.description)}</p></div><span class="pill">${module.origin === 'trilha' ? 'Trilha' : 'Complementar'}</span></div>
      <div class="subtabs" aria-label="Visualização da trilha">
        <button type="button" data-action="trail-view" data-id="list" aria-pressed="${ui.trailMode !== 'map'}">Lista</button>
        <button type="button" data-action="trail-view" data-id="map" aria-pressed="${ui.trailMode === 'map'}">Dependências</button></div>
      ${ui.trailMode === 'map' ? dependencyList(state, current) : `<ol class="objectives">${current.map(row => objectiveRow(state, row)).join('')}</ol>`}
      ${module.origin === 'trilha' ? '<p class="module-foot">Links individuais em conferência. O botão de material abre o índice da Trilha.</p>' : `<p class="module-foot">${external(state.sources.roadmap, 'Consultar roadmap.sh')}</p>`}
    </section></div>`;
}

function objectiveRow(state, row) {
  const total = state.dependencies.filter(item => item.objective_id === row.id).length;
  return `<li><span class="objective-index">${e(row.id.toUpperCase())}</span>
    <button class="row-name" type="button" data-action="objective" data-id="${e(row.id)}"><strong>${e(row.title)}</strong>
      <small>${formatMinutes(row.minutes)}${total ? ` · ${total} ${total === 1 ? 'pré-requisito' : 'pré-requisitos'}` : ''}</small></button>
    <span class="pill status-${e(row.status)}">${e(label(STATUSES, row.status))}</span></li>`;
}

function dependencyList(state, items) {
  return `<ol class="dependency-list">${items.map(row => {
    const parents = state.dependencies.filter(item => item.objective_id === row.id)
      .map(link => state.objectives.find(item => item.id === link.requires_id)).filter(Boolean);
    return `<li><i class="dependency-node"></i><div><button class="row-name" type="button" data-action="objective" data-id="${e(row.id)}">${e(row.title)}</button>
      <div class="dependency-parents">${parents.length ? parents.map(parent => button('objective', parent.title, { id: parent.id, variant: 'chip', glyph: 'layers' })).join('') : '<span>Sem pré-requisito</span>'}</div></div></li>`;
  }).join('')}</ol>`;
}

export function goalsView(state) {
  const active = state.goals.filter(row => row.active);
  const archived = state.goals.filter(row => !row.active);
  return pageHeader('Metas', `${active.length} de 3 metas ativas.`,
    button('new-goal', 'Nova meta', { glyph: 'plus', variant: 'primary', extra: active.length >= 3 ? 'disabled title="Arquive uma meta para liberar espaço"' : '' }))
    + `<div class="goal-grid">${active.map(goalCard).join('')}</div>`
    + (active.length ? '' : empty('Crie uma meta com prazo', 'Escolha um módulo, uma quantidade de objetivos ou uma entrega.',
      button('new-goal', 'Criar meta', { glyph: 'plus', variant: 'primary' })))
    + (archived.length ? `<section class="panel archive-panel"><div class="panel-heading"><h2>Arquivadas</h2></div>
      <ul class="done-list">${archived.map(row => `<li><span>${e(row.title)}</span>${button('edit-goal', 'Editar', { id: row.id, variant: 'ghost' })}</li>`).join('')}</ul></section>` : '');
}

function goalCard(goal) {
  return `<article class="panel goal-card"><div class="panel-heading"><span class="pill status-${goal.overdue ? 'late' : goal.percent === 100 ? 'done' : 'started'}">${goal.overdue ? 'Em atraso' : goal.percent === 100 ? 'Concluída' : GOAL_KIND[goal.kind]}</span>
    ${button('edit-goal', '', { id: goal.id, glyph: 'edit', variant: 'icon-button', extra: `aria-label="Editar ${e(goal.title)}"` })}</div>
    <h2>${e(goal.title)}</h2><div class="mini-meta"><span>Até ${dateLabel(goal.due_day)}</span><strong>${goal.percent}%</strong></div>
    ${meter(goal.percent, 100, 'Progresso da meta')}
    <dl class="week-facts"><div><dt>${goal.kind === 'delivery' ? 'Entrega' : 'Objetivos'}</dt><dd>${goal.done} / ${goal.target}</dd></div>
      ${goal.kind !== 'delivery' ? `<div><dt>Ritmo necessário</dt><dd>${goal.required == null ? 'Prazo vencido' : `${number(goal.required)} / semana`}</dd></div>
      <div><dt>Projeção</dt><dd>${goal.percent === 100 ? 'Concluída' : goal.projected ? dateLabel(goal.projected) : 'Histórico insuficiente'}</dd></div>` : ''}</dl>
    ${goal.kind === 'delivery' ? button('deliver', goal.delivered ? 'Reabrir entrega' : 'Marcar entregue', { id: goal.id, glyph: 'check' }) : ''}</article>`;
}

export function progressView(state) {
  const days = Object.keys(state.activity).filter(day => day <= state.day);
  const achieved = state.objectives.filter(row => row.status === 'done' || row.status === 'known').length;
  return pageHeader('Progresso', 'Acompanhe sua constância pelo histórico de tarefas concluídas.')
    + `<div class="stat-strip">${stat('Sequência atual', state.streak.current, 'dias de estudo')}${stat('Melhor sequência', state.streak.best, 'dias de estudo')}${stat('Trilha avançada', achieved, `de ${state.objectives.length} objetivos`)}</div>
      <section class="panel heat-panel"><div class="panel-heading"><div><h2>Atividade de estudo</h2><p>Últimas 12 semanas · tarefas concluídas por dia</p></div><span class="pill">${days.length} ${days.length === 1 ? 'dia ativo' : 'dias ativos'} no histórico</span></div>
        ${heatmap(state)}
        <div class="heat-footer"><p>A sequência conta dias estudados e tolera um dia de folga por semana.</p><div class="heat-legend"><span>Menos</span>${[0, 1, 2, 3, 4].map(level => `<i class="heat-${level}"></i>`).join('')}<span>Mais</span></div></div>
      </section><section class="panel module-summary"><div class="panel-heading"><div><h2>Objetivos por módulo</h2><p>Concluídos ou marcados como “Já sei”</p></div></div>
        ${state.modules.map(module => moduleProgress(state, module)).join('')}</section>`;
}

function stat(title, value, detail) {
  return `<div class="stat"><span>${title}</span><strong>${value}</strong><small>${detail}</small></div>`;
}

function heatmap(state) {
  const start = offsetDate(state.week.start, -77);
  const cells = [];
  let lastMonth = '';
  for (let index = 0; index < 12; index++) {
    const monday = offsetDate(start, index * 7);
    const month = dateLabel(monday, { month: 'short' });
    const heading = month === lastMonth ? '&nbsp;' : month;
    lastMonth = month;
    const days = WEEKDAYS.map((_, weekday) => {
      const day = offsetDate(monday, weekday);
      const count = state.activity[day] ?? 0;
      const title = `${dateLabel(day)} · ${day > state.day ? 'data futura' : `${count} tarefas concluídas`}`;
      return `<div class="${day > state.day ? 'heat-future' : `heat-${Math.min(count, 4)}`}${day === state.day ? ' heat-today' : ''}" title="${e(title)}"></div>`;
    }).join('');
    cells.push(`<div class="heat-week"><span>${heading}</span>${days}</div>`);
  }
  const recent = Object.entries(state.activity).filter(([day]) => day >= start && day <= state.day).reverse();
  return `<div class="heat-wrap"><div role="img" aria-label="Mapa de calor das conclusões por dia. Consulte a tabela de atividade abaixo para os valores." class="heat-grid">
    <div class="heat-labels"><span>&nbsp;</span>${WEEKDAYS.map(day => `<small>${day.slice(0, 3)}</small>`).join('')}</div>${cells.join('')}</div></div>
    ${recent.length ? `<details class="heat-table"><summary>Ver dias com atividade</summary><table><thead><tr><th scope="col">Dia</th><th scope="col">Tarefas concluídas</th></tr></thead>
      <tbody>${recent.map(([day, count]) => `<tr><td>${dateLabel(day)}</td><td>${count}</td></tr>`).join('')}</tbody></table></details>` : '<p class="inside-empty">A primeira tarefa concluída marcará o primeiro dia de atividade.</p>'}`;
}

function moduleProgress(state, module) {
  const items = state.objectives.filter(row => row.module_id === module.id);
  const done = items.filter(row => ['known', 'done'].includes(row.status)).length;
  return `<div class="module-progress"><span>${e(module.title)}</span>${meter(done, items.length, e(module.title))}<strong>${done}/${items.length}</strong></div>`;
}

export function settingsView(state) {
  return pageHeader('Ajustes', 'Defina sua disponibilidade e exporte seu histórico.')
    + `<div class="settings-layout"><form id="settings-form" class="panel settings-panel">
      <div class="panel-heading"><div><h2>Rotina de estudo</h2><p>Minutos disponíveis em cada dia da semana.</p></div><span class="panel-icon">${icon('clock')}</span></div>
      <div class="fields availability">${WEEKDAYS.map((day, i) => `<label>${day}<input type="number" name="day${i}" min="0" max="1440" value="${state.settings.availability[i]}" required></label>`).join('')}</div>
      <p class="capacity-summary">Capacidade semanal <strong id="capacity">${formatMinutes(state.capacity)}</strong></p>
      <div class="fields compact"><label>Virada do dia <select name="rollover">
        ${Array.from({ length: 24 }, (_, hour) => `<option value="${hour}"${hour === state.settings.rollover ? ' selected' : ''}>${String(hour).padStart(2, '0')}:00</option>`).join('')}
      </select><small>Horário de São Paulo</small></label>
      <label>Meta semanal de objetivos<input type="number" name="weeklyTarget" min="1" max="56" value="${state.settings.weekly_target}" required></label></div>
      <button type="submit" class="btn primary">Salvar ajustes</button></form>
      <div class="settings-side"><section class="panel settings-panel"><div class="panel-heading"><div><h2>Seus dados</h2><p>Exporte tarefas, progresso, metas, ajustes e histórico.</p></div></div>
        <div class="link-stack"><a class="btn secondary" href="/api/export.json">${icon('download', 17)} Baixar JSON</a><a class="btn secondary" href="/api/export.csv">${icon('download', 17)} Baixar CSV</a></div></section>
        <section class="panel settings-panel"><div class="panel-heading"><div><h2>Consulta offline</h2><p>Este navegador guarda a última lista sincronizada de Hoje. Sair da conta apaga essa cópia.</p></div></div></section></div></div>`;
}

export function view(screen, state, ui) {
  switch (screen) {
    case 'quadro': return boardView(state);
    case 'trilha': return trailView(state, ui);
    case 'metas': return goalsView(state);
    case 'progresso': return progressView(state);
    case 'ajustes': return settingsView(state);
    default: return todayView(state);
  }
}
