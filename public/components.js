const ICONS = {
  today: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18m-12 5h3v3H9z"/>',
  board: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M9 4v16m6-16v16M6 8v3m6-3v5m6-5v2"/>',
  trail: '<circle cx="5" cy="6" r="2"/><circle cx="19" cy="18" r="2"/><path d="M7 6h8a3 3 0 0 1 0 6H9a3 3 0 0 0 0 6h8"/>',
  goals: '<circle cx="12" cy="12" r="9"/><circle cx="12" cy="12" r="5"/><circle cx="12" cy="12" r="1"/>',
  progress: '<path d="M3 3v18h18M8 16v-3m5 3V9m5 7V6"/>',
  settings: '<path d="M4 6h16M4 12h16M4 18h16M8 4v4m8 2v4m-6 2v4"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  check: '<path d="m5 12 4 4L19 6"/>',
  clock: '<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
  calendar: '<rect x="3" y="5" width="18" height="16" rx="2"/><path d="M16 3v4M8 3v4M3 10h18"/>',
  play: '<path d="m8 5 12 7-12 7z"/>',
  arrow: '<path d="M4 12h15m-5-5 5 5-5 5"/>',
  external: '<path d="M13 5h6v6m0-6-9 9m7-1v6H5V7h6"/>',
  grip: '<path d="M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01" stroke-width="3"/>',
  close: '<path d="m6 6 12 12M6 18 18 6"/>',
  chevron: '<path d="m8 10 4 4 4-4"/>',
  up: '<path d="m6 15 6-6 6 6"/>',
  down: '<path d="m6 9 6 6 6-6"/>',
  search: '<circle cx="10.5" cy="10.5" r="5.5"/><path d="m15 15 5 5"/>',
  logout: '<path d="M13 5H5v14h8m-2-7h9m-3-3 3 3-3 3"/>',
  edit: '<path d="m14 6 4 4m-9 8-4 1 1-4L17 4l3 3z"/>',
  download: '<path d="M12 4v11m-4-4 4 4 4-4M5 16v4h14v-4"/>',
  alert: '<path d="m12 4 9 16H3zM12 9v4m0 3h.01"/>',
  layers: '<path d="m12 3 9 5-9 5-9-5zM3 12l9 5 9-5M3 16l9 5 9-5"/>'
};

export const NAV = [
  ['today', 'hoje', 'Hoje'], ['board', 'quadro', 'Quadro'], ['trail', 'trilha', 'Trilha'],
  ['goals', 'metas', 'Metas'], ['progress', 'progresso', 'Progresso'], ['settings', 'ajustes', 'Ajustes']
];
export const BUCKETS = [['backlog', 'Backlog'], ['week', 'Esta semana'], ['today', 'Hoje'], ['focus', 'Em foco'], ['done', 'Feito']];
export const KINDS = [['study', 'Estudar'], ['practice', 'Praticar'], ['project', 'Projeto'], ['review', 'Revisão']];
export const STATUSES = [['pending', 'Não iniciado'], ['started', 'Em andamento'], ['done', 'Concluído'], ['known', 'Já sei']];
export const ORIGINS = [['trilha', 'Trilha'], ['roadmap', 'Roadmap'], ['estágio', 'Estágio'], ['pessoal', 'Pessoal']];
export const WEEKDAYS = ['Segunda', 'Terça', 'Quarta', 'Quinta', 'Sexta', 'Sábado', 'Domingo'];
export const SNAPSHOT_KEY = 'rota-offline-today-v1';

export function icon(name, size = 20) {
  return `<svg aria-hidden="true" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round">${ICONS[name] ?? ''}</svg>`;
}

export function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, char => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[char]);
}

export function label(options, value) {
  return options.find(([key]) => key === value)?.[1] ?? value;
}

export function brand() {
  return '<div class="brand"><i class="brand-mark" aria-hidden="true"></i><span>rota<span class="brand-dot">.</span><small>Plano de estudos</small></span></div>';
}

export function dateLabel(day, options = { day: 'numeric', month: 'short' }) {
  if (!day) return '—';
  return new Intl.DateTimeFormat('pt-BR', { ...options, timeZone: 'UTC' }).format(new Date(day));
}

export function offsetDate(day, offset) {
  return new Date(Date.parse(day) + offset * 86400000).toISOString().slice(0, 10);
}

export function formatMinutes(minutes) {
  const hours = Math.floor(minutes / 60);
  const rest = minutes % 60;
  if (!hours) return `${rest} min`;
  return rest ? `${hours} h ${rest} min` : `${hours} h`;
}

export function number(value) {
  return new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 2 }).format(value);
}

export function button(name, text, { glyph, variant = 'secondary', id = '', extra = '' } = {}) {
  return `<button type="button" class="btn ${variant}" data-action="${name}"${id ? ` data-id="${escapeHtml(id)}"` : ''} ${extra}>${glyph ? icon(glyph, 17) : ''}${text ? `<span>${escapeHtml(text)}</span>` : ''}</button>`;
}

export function external(url, title) {
  if (typeof url !== 'string' || !/^https:\/\//.test(url)) return '';
  return `<a class="text-link" href="${escapeHtml(url)}" target="_blank" rel="noopener noreferrer">${escapeHtml(title)} ${icon('external', 15)}</a>`;
}

export function meter(value, max, text, className = '') {
  return `<progress class="meter ${className}" value="${Math.min(value, max)}" max="${max || 1}" aria-label="${escapeHtml(text)}"></progress>`;
}

export function options(items, selected) {
  return items.map(([key, text]) => `<option value="${escapeHtml(key)}"${key === selected ? ' selected' : ''}>${escapeHtml(text)}</option>`).join('');
}

export function empty(title, body, action = '') {
  return `<div class="empty"><i class="empty-symbol">${icon('trail', 23)}</i><strong>${escapeHtml(title)}</strong><p>${escapeHtml(body)}</p>${action}</div>`;
}

export function objectiveFor(state, task) {
  return state.objectives.find(item => item.id === task.objective_id);
}

export function moduleFor(state, id) {
  return state.modules.find(item => item.id === id);
}

export function contextLabel(state, task) {
  const module = moduleFor(state, objectiveFor(state, task)?.module_id);
  return module?.title ?? label(ORIGINS, task.origin);
}

export function studyTasks(state) {
  return state.tasks.filter(task => task.bucket === 'focus' || task.bucket === 'today' ||
    (task.bucket === 'week' && task.planned_day && task.planned_day <= state.day))
    .sort((first, second) => Number(second.bucket === 'focus') - Number(first.bucket === 'focus') || first.position - second.position);
}
