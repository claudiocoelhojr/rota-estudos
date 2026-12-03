import { BUCKETS, button, escapeHtml as e, external, formatMinutes, label, meter } from './components.js';
import plan from './study-plan.json' with { type: 'json' };

export function renderTrailTabs(showCatalog) {
  return `<div class="subtabs trail-tabs" aria-label="Conteúdo da Trilha">
    <button type="button" data-action="trail-source" data-id="plan" aria-pressed="${!showCatalog}">Plano de 48 semanas</button>
    <button type="button" data-action="trail-source" data-id="catalog" aria-pressed="${showCatalog}">Catálogo original</button>
  </div>`;
}

export function renderStudyPlan(state, ui) {
  const tasks = new Map(state.tasks.filter(task => task.plan_week).map(task => [task.plan_week, task]));
  const completed = [...tasks.values()].filter(task => task.bucket === 'done').length;
  const week = plan.weeks.find(row => row.id === ui.planWeek) ??
    plan.weeks.find(row => tasks.get(row.id)?.bucket !== 'done') ?? plan.weeks[0];
  const showMilestones = ui.planPanel === 'milestones';
  return `<div class="trail-intro panel"><div><strong>${completed} de ${plan.weeks.length}</strong><span> semanas concluídas</span>
    <small class="plan-pace">${formatMinutes(plan.dailyMinutes.min)} a ${formatMinutes(plan.dailyMinutes.max)} de estudo por dia</small></div>
    ${meter(completed, plan.weeks.length, 'Semanas concluídas')}</div>
    <div class="subtabs plan-tabs" aria-label="Seções do plano">
      <button type="button" data-action="plan-panel" data-id="weeks" aria-pressed="${!showMilestones}">Semanas</button>
      <button type="button" data-action="plan-panel" data-id="milestones" aria-pressed="${showMilestones}">Marcos de projeto</button>
    </div>
    ${showMilestones ? renderMilestones() : renderWeeks(week, tasks)}`;
}

function renderWeeks(selected, tasks) {
  const phase = plan.phases.find(row => row.id === selected.phase);
  const weeks = plan.weeks.filter(row => row.phase === phase.id);
  const modules = plan.modules.filter(row => row.phase === phase.id);
  return `<div class="plan-phases" aria-label="Fases do plano">
    ${plan.phases.map(row => phaseButton(row, phase.id)).join('')}
  </div><div class="trail-layout study-layout">
    <aside class="panel plan-week-list" data-phase="${e(phase.id)}" aria-label="Semanas da fase ${e(phase.id)}">
      <header><h2>Semanas da fase ${e(phase.id)}</h2><p>${e(phase.description)}</p></header>
      <div class="plan-week-options">${weeks.map(row => weekButton(row, selected.id, tasks.get(row.id))).join('')}</div>
    </aside>
    <div class="study-main">
      ${weekDetail(selected, tasks.get(selected.id))}
      <section class="panel plan-modules"><h2>Módulos da fase ${e(phase.id)}</h2><dl>${modules.map(module =>
        `<div><dt>${e(module.id)} · ${e(module.title)}</dt><dd>${e(module.problem)}</dd></div>`).join('')}</dl></section>
    </div></div>`;
}

function phaseButton(phase, active) {
  const week = plan.weeks.find(row => row.phase === phase.id);
  return `<button class="panel plan-phase" type="button" data-action="plan-phase" data-id="${e(week.id)}" aria-pressed="${phase.id === active}">
    <span>Fase ${e(phase.id)} · ${e(phase.months)}</span><strong>${e(phase.title)}</strong></button>`;
}

function weekButton(week, selected, task) {
  const status = task ? label(BUCKETS, task.bucket) : '';
  return `<button class="module-nav${week.id === selected ? ' is-active' : ''}" type="button"
    data-action="plan-week" data-id="${e(week.id)}" aria-pressed="${week.id === selected}">
    <span class="plan-week-code">${e(week.id)}</span><span>${e(week.title)}</span>
    ${status ? `<small>${e(status)}</small>` : ''}</button>`;
}

function weekDetail(week, task) {
  const modules = week.modules.map(id => plan.modules.find(module => module.id === id));
  const status = task ? label(BUCKETS, task.bucket) : 'Sem tarefa no Quadro';
  const planButton = task
    ? button('edit-task', 'Abrir tarefa', { id: task.id, variant: 'secondary' })
    : button('plan-week-task', 'Adicionar ao Backlog', { id: week.id, glyph: 'plus', variant: 'primary' });
  return `<article class="panel study-week" aria-labelledby="study-week-title">
    <header class="panel-heading"><div><p class="plan-week-code">${e(week.id)}</p><h2 id="study-week-title">${e(week.title)}</h2>
      <p>${modules.map(module => `${e(module.id)} · ${e(module.title)}`).join(' / ')}</p></div>
      <span class="pill">${e(status)}</span></header>
    <section><h3>Problema de negócio ou objetivo técnico</h3><p>${e(week.problem)}</p></section>
    <section><h3>Checklist de conteúdos</h3><ul>${week.checklist.map(item => `<li>${e(item)}</li>`).join('')}</ul></section>
    <section><h3>Cursos, vídeos e leituras recomendadas</h3><ul class="resource-list">
      ${week.resources.map(resourceCard).join('')}</ul></section>
    <section><h3>Desafio prático</h3><p>${e(week.challenge)}</p></section>
    <section class="plan-pitfall"><h3>Alerta anti-armadilha</h3><p>${e(week.pitfall)}</p></section>
    <footer class="plan-actions">${planButton}</footer>
  </article>`;
}

function resourceCard(resource) {
  return `<li>${external(resource.url, resource.name)}
    <small>${e(resource.provider)} · ${e(resource.format)} · ${e(resource.cost)}</small>
    <p>${e(resource.focus)}</p></li>`;
}

function renderMilestones() {
  return `<div class="plan-milestones">${plan.milestones.map(milestone => `<article class="panel plan-milestone">
    <header><p class="plan-week-code">${e(milestone.id)} · ${e(milestone.months)}</p><h2>${e(milestone.title)}</h2></header>
    <p>${e(milestone.problem)}</p><dl><dt>Evidência de entrega</dt><dd>${e(milestone.challenge)}</dd></dl>
    <div class="dependency-parents" aria-label="Semanas de apoio">${milestone.weeks.map(id =>
      button('milestone-week', id, { id, variant: 'chip' })).join('')}</div></article>`).join('')}</div>`;
}
