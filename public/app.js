import { NAV, SNAPSHOT_KEY, brand, button, contextLabel, empty, formatMinutes, icon, studyTasks } from './components.js';
import { connectBoard } from './board.js';
import { view } from './views.js';
import { createEditors, syncGoalFields, taskPayload } from './editors.js';

const root = document.querySelector('#app');
const dialog = document.querySelector('#dialog');
const toast = document.querySelector('#toast');
const ui = { module: 'prep', trailMode: 'list', trailSource: 'plan', planPanel: 'weeks' };
let state;
let setup = false;
let busy = false;
let toastTimeout;
let lastShortcut;

function screen() {
  const value = location.hash.slice(1);
  return NAV.some(([, slug]) => slug === value) ? value : 'hoje';
}

async function request(path, body) {
  const response = await fetch(path, body === undefined ? { cache: 'no-store' } : {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body)
  });
  const result = await response.json();
  if (!response.ok) {
    const error = new Error(result.error ?? 'Tente novamente.');
    error.status = response.status;
    throw error;
  }
  return result;
}

function announce(message) {
  toast.textContent = message;
  toast.hidden = false;
  clearTimeout(toastTimeout);
  toastTimeout = setTimeout(() => { toast.hidden = true; }, 4400);
}

function syncSnapshot() {
  try {
    const tasks = studyTasks(state).map(row => ({ title: row.title, minutes: row.minutes, context: contextLabel(state, row) }));
    localStorage.setItem(SNAPSHOT_KEY, JSON.stringify({ generatedAt: state.generatedAt, tasks }));
  } catch (ignored) {
    // Online planning still works when the browser blocks local storage.
  }
}

function clearSnapshot() {
  try { localStorage.removeItem(SNAPSHOT_KEY); } catch (ignored) {}
}

function shell() {
  return `<div class="layout"><aside class="sidebar">
      <a href="#hoje" class="brand-link" aria-label="Rota, ir para Hoje">${brand()}</a>
      <nav id="main-nav" aria-label="Navegação principal"></nav>
      <div class="sidebar-foot"><div class="profile-mark">${icon('trail', 20)}</div><div><strong>Meu espaço</strong><small>Engenharia de Dados</small></div>
        ${button('logout', '', { glyph: 'logout', variant: 'icon-button', extra: 'aria-label="Sair da conta" title="Sair da conta"' })}</div>
    </aside><div class="workspace"><div class="topbar">
      ${button('search', 'Buscar', { glyph: 'search', variant: 'search-button', extra: 'aria-keyshortcuts="/"' })}<kbd class="search-shortcut">/</kbd>
    </div><main id="main" tabindex="-1"></main></div></div>`;
}

function render(focusMain = false) {
  if (!state) return;
  resetDrag();
  const current = screen();
  const title = NAV.find(([, slug]) => slug === current)[2];
  const oldScroll = root.querySelector('.board-grid')?.scrollLeft ?? 0;
  const previousWeeks = root.querySelector('.plan-week-list');
  const previousWeekScroll = previousWeeks?.querySelector('.plan-week-options').scrollTop ?? 0;
  if (!root.querySelector('.layout')) root.innerHTML = shell();
  const nav = root.querySelector('#main-nav');
  if (nav.dataset.current !== current) {
    nav.innerHTML = NAV.map(([glyph, slug, name]) => `<a class="nav-item${slug === current ? ' nav-active' : ''}"
      href="#${slug}"${slug === current ? ' aria-current="page"' : ''}>${icon(glyph, 20)}<span>${name}</span></a>`).join('');
    nav.dataset.current = current;
  }
  const main = root.querySelector('#main');
  main.innerHTML = view(current, state, ui);
  const grid = root.querySelector('.board-grid');
  if (grid) grid.scrollLeft = oldScroll;
  const weekList = root.querySelector('.plan-week-list');
  if (weekList?.dataset.phase === previousWeeks?.dataset.phase && weekList) {
    weekList.querySelector('.plan-week-options').scrollTop = previousWeekScroll;
  }
  document.title = `${title} — Rota`;
  if (focusMain) {
    main.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }
}

function renderLogin(firstTime) {
  setup = firstTime;
  state = undefined;
  root.innerHTML = `<main id="main" class="login-page" tabindex="-1"><section class="login-surface">
    ${brand()}<h1>${firstTime ? 'Configure o Rota' : 'Volte ao seu plano'}</h1>
    <p>${firstTime ? 'Use o código que aparece no terminal para criar sua senha.' : 'Entre para abrir seu plano de estudos.'}</p>
    <form id="login-form" class="fields">${firstTime ? '<label>Código de configuração<input name="code" required maxlength="16" autocomplete="off" spellcheck="false"></label>' : ''}
      <label>${firstTime ? 'Nova senha' : 'Senha'}<input name="password" type="password" required ${firstTime ? 'minlength="12"' : ''}
        maxlength="128" autocomplete="${firstTime ? 'new-password' : 'current-password'}"></label>
      ${firstTime ? '<small>Use pelo menos 12 caracteres.</small>' : ''}
      <p class="form-error" role="alert" hidden></p>
      <button type="submit" class="btn primary">${firstTime ? 'Criar senha e entrar' : 'Entrar'}</button>
    </form></section></main>`;
}

async function openApp() {
  try {
    const session = await request('/api/session');
    if (!session.authenticated) {
      clearSnapshot();
      if (dialog.open) dialog.close();
      return renderLogin(session.firstTime);
    }
    state = await request('/api/state');
    syncSnapshot();
    render();
  } catch {
    if (!navigator.onLine) return location.assign('/offline.html');
    root.innerHTML = `<main id="main" class="boot" tabindex="-1">${brand()}${empty('Não foi possível abrir o Rota',
      'Confira se o servidor local está em execução e tente de novo.', button('retry', 'Tentar novamente', { variant: 'primary' }))}</main>`;
  }
}

async function refreshDay() {
  if (!state || busy || dialog.open || document.visibilityState !== 'visible' || screen() === 'ajustes') return;
  try {
    const fresh = await request('/api/state');
    if (!state || busy || dialog.open || fresh.day === state.day) return;
    state = fresh;
    syncSnapshot();
    render();
  } catch (error) {
    if (error.status === 401) await openApp();
  }
}

const editors = createEditors(dialog, () => state, () => ui.module, announce);
const resetDrag = connectBoard(root, move, announce, id => editors.task(state.tasks.find(row => row.id === id)));

function optimistic(body) {
  if (!['task.move', 'task.defer'].includes(body.action)) return;
  const task = state.tasks.find(row => row.id === body.id);
  if (!task) return;
  const from = task.bucket;
  task.bucket = body.action === 'task.defer' ? 'week' : body.bucket;
  if (body.action === 'task.defer') {
    task.planned_day = state.tomorrow;
    task.deferrals++;
  } else if (from !== task.bucket) {
    if (task.bucket !== 'done') task.planned_day = ['today', 'focus'].includes(task.bucket) ? state.day : null;
    task.completed_day = task.bucket === 'done' ? state.day : null;
    if (task.bucket === 'done') state.week.completedTasks++;
    if (from === 'done') state.week.completedTasks--;
  }
  const other = state.tasks.filter(row => row.id !== task.id);
  const same = other.filter(row => row.bucket === task.bucket);
  const index = body.before ? same.findIndex(row => row.id === body.before) : same.length;
  same.splice(index < 0 ? same.length : index, 0, task);
  same.forEach((row, position) => { row.position = position; });
  state.tasks = [...other.filter(row => row.bucket !== task.bucket), ...same];
  render();
}

function restoreFocus(dataset) {
  let target;
  if (dataset?.drag) target = root.querySelector(`[data-drag="${CSS.escape(dataset.drag)}"]`);
  if (dataset?.action) target = [...root.querySelectorAll('[data-action]')].find(item =>
    item.dataset.action === dataset.action && item.dataset.id === dataset.id);
  (target ?? root.querySelector('#main'))?.focus({ preventScroll: true });
}

function formError(form, message) {
  const status = form?.querySelector('.form-error');
  if (!status) return announce(message);
  status.textContent = message;
  status.hidden = false;
}

async function save(body, message, form = null) {
  if (busy) return;
  busy = true;
  const previous = structuredClone(state);
  const focusTarget = document.activeElement?.dataset;
  const submit = form?.querySelector('[type="submit"]');
  if (submit) submit.disabled = true;
  try {
    if (!dialog.open) optimistic(body);
    const response = await request('/api/command', body);
    state = response.state;
    syncSnapshot();
    if (dialog.open) dialog.close();
    render();
    restoreFocus(focusTarget);
    announce(message);
  } catch (error) {
    state = previous;
    if (form) formError(form, error.message);
    else {
      if (!dialog.open) render();
      restoreFocus(focusTarget);
      announce(error.message);
    }
    if (error.status === 401) await openApp();
  } finally {
    if (submit) submit.disabled = false;
    busy = false;
  }
}

function move(id, bucket, before = null) {
  const messages = { done: 'Tarefa concluída.', focus: 'Tarefa em foco.', today: 'Tarefa no plano de hoje.' };
  return save({ action: 'task.move', id, bucket, before }, messages[bucket] ?? 'Tarefa movida.');
}

async function logout() {
  if (busy) return;
  try {
    await request('/api/logout', {});
    clearSnapshot();
    if (dialog.open) dialog.close();
    renderLogin(false);
  } catch (error) { announce(error.message); }
}

const actions = {
  'close-dialog': () => dialog.close(), retry: openApp, logout, search: editors.search,
  'new-task': (id, control) => editors.task(null, { bucket: control.dataset.bucket ?? (screen() === 'hoje' ? 'today' : 'backlog') }),
  'edit-task': id => editors.task(state.tasks.find(row => row.id === id)),
  'task-from-objective': id => editors.task(null, { objectiveId: id }),
  'new-goal': () => editors.goal(),
  'edit-goal': id => editors.goal(state.goals.find(row => row.id === id)),
  objective: id => editors.objective(state.objectives.find(row => row.id === id)),
  focus: id => move(id, 'focus'), complete: id => move(id, 'done'), reopen: id => move(id, 'today'),
  defer: id => save({ action: 'task.defer', id }, 'Tarefa adiada para amanhã.'),
  'pull-backlog': () => save({ action: 'task.pull' }, 'Tarefas adicionadas ao dia.'),
  'archive-goal': id => save({ action: 'goal.archive', id }, 'Meta arquivada.'),
  deliver: id => save({ action: 'goal.deliver', id }, 'Entrega atualizada.'),
  discard: editors.confirmDiscard,
  'confirm-discard': id => save({ action: 'task.archive', id }, 'Tarefa descartada.'),
  module: id => changeView('module', id, 'module'),
  'trail-view': id => changeView('trailMode', id, 'trail-view'),
  'trail-source': id => changeView('trailSource', id, 'trail-source'),
  'plan-panel': id => changeView('planPanel', id, 'plan-panel'),
  'plan-phase': id => changeView('planWeek', id, 'plan-phase'),
  'plan-week': id => changeView('planWeek', id, 'plan-week'),
  'milestone-week': id => {
    ui.planPanel = 'weeks';
    changeView('planWeek', id, 'plan-week');
  },
  'plan-week-task': id => save({ action: 'task.plan-week', week: id }, 'Semana adicionada ao Backlog.'),
  'check-remove': (id, control) => control.closest('.checklist-line').remove(),
  'check-add': editors.addChecklist
};

function changeView(key, id, action) {
  ui[key] = id;
  render();
  restoreFocus({ action, id });
}

document.addEventListener('click', event => {
  const control = event.target.closest('[data-action]');
  if (control && !control.disabled) actions[control.dataset.action]?.(control.dataset.id, control);
});

async function submitLogin(form, values) {
  const submit = form.querySelector('button[type="submit"]');
  submit.disabled = true;
  try {
    await request(setup ? '/api/setup' : '/api/login', values);
    await openApp();
    root.querySelector('#main')?.focus({ preventScroll: true });
  } catch (error) { formError(form, error.message); }
  finally { submit.disabled = false; }
}

function dailyValues(form) {
  return Array.from({ length: 7 }, (_, day) => Number(form.elements['day' + day].value));
}

function submitGoal(form, values) {
  const current = state.goals.find(row => row.id === form.dataset.id);
  return save({ action: 'goal.save', id: form.dataset.id, title: values.title, kind: values.kind,
    due: values.due, target: Number(values.target), moduleId: values.moduleId,
    active: !current || Boolean(current.active) || values.reactivate === 'on' }, 'Meta salva.', form);
}

document.addEventListener('submit', event => {
  const form = event.target;
  if (!form.id) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  if (form.id === 'login-form') return submitLogin(form, values);
  if (form.id === 'task-form') return save(taskPayload(form, values), 'Tarefa salva.', form);
  if (form.id === 'goal-form') return submitGoal(form, values);
  if (form.id === 'objective-form') return save({ action: 'objective.status', id: form.dataset.id,
    status: values.status, confidence: Number(values.confidence) }, 'Objetivo atualizado.', form);
  if (form.id === 'settings-form') return save({ action: 'settings.save', rollover: Number(values.rollover),
    weeklyTarget: Number(values.weeklyTarget), availability: dailyValues(form) }, 'Ajustes salvos.', form);
});

document.addEventListener('input', event => {
  const field = event.target;
  if (field.id === 'search-query') editors.updateSearch(field.value);
  if (field.form?.id === 'goal-form' && field.name === 'kind') syncGoalFields(field.form);
  if (field.form?.id === 'objective-form' && field.name === 'status') dialog.querySelector('#confidence-field').hidden = field.value !== 'known';
  if (field.form?.id === 'settings-form' && /^day\d$/.test(field.name)) {
    root.querySelector('#capacity').textContent = formatMinutes(dailyValues(field.form).reduce((sum, value) => sum + value, 0));
  }
});

document.addEventListener('keydown', event => {
  if (!state || dialog.open || event.ctrlKey || event.metaKey || event.altKey ||
    event.target.closest('input,select,textarea,[contenteditable="true"]')) return;
  const key = event.key.toLowerCase();
  if (key === 'n') { event.preventDefault(); actions['new-task']('', { dataset: {} }); }
  if (key === '/') { event.preventDefault(); editors.search(); }
  if (key === 'x' && screen() === 'hoje' && studyTasks(state).length) { event.preventDefault(); move(studyTasks(state)[0].id, 'done'); }
  if (key === 'g') lastShortcut = Date.now();
  if (key === 'h' && Date.now() - (lastShortcut ?? 0) < 1200) location.hash = 'hoje';
});

window.addEventListener('hashchange', () => {
  if (dialog.open) dialog.close();
  render(true);
});
window.addEventListener('offline', () => { if (state) location.assign('/offline.html'); });
setInterval(refreshDay, 60_000);
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});
openApp();
