import { SNAPSHOT_KEY, brand, escapeHtml, formatMinutes, icon } from './components.js';

let snapshot;
try { snapshot = JSON.parse(localStorage.getItem(SNAPSHOT_KEY)); } catch { snapshot = null; }
const page = document.querySelector('#offline');
const lastSync = snapshot ? new Date(snapshot.generatedAt).toLocaleString('pt-BR', {timeZone:'America/Sao_Paulo'}) : '';
const list = snapshot?.tasks.map(task => `<li><div><strong>${escapeHtml(task.title)}</strong><small>${escapeHtml(task.context)}</small></div><span>${formatMinutes(task.minutes)}</span></li>`).join('') ?? '';
page.innerHTML = `${brand()}<div class="offline-body"><span class="pill warning">Modo offline</span><h1>Hoje</h1>
  <p>${snapshot ? `Última sincronização em ${escapeHtml(lastSync)}. Reconecte para atualizar suas tarefas.` : 'Abra o Rota com conexão para salvar uma cópia de Hoje neste navegador.'}</p>
  ${snapshot ? `<ul class="offline-tasks">${list || '<li>Nenhuma tarefa planejada na última sincronização.</li>'}</ul>` : ''}
  <a href="/" class="btn secondary">${icon('arrow', 16)} Tentar reconectar</a></div>`;
