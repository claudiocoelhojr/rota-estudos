import assert from 'node:assert/strict';
import { mkdtempSync, readFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import plan from '../public/study-plan.json' with { type: 'json' };
import { view } from '../public/views.js';
import { createStore } from '../src/store.ts';

const NOW = new Date('2026-12-03T15:00:00Z');

test('the syllabus covers three phases, 11 modules, 48 weeks and all six milestones', () => {
  assert.deepEqual(plan.phases.map(phase => phase.id), ['A', 'B', 'C']);
  assert.deepEqual(plan.modules.map(module => module.id), ['A1', 'A2', 'A3', 'B1', 'B2', 'B3', 'B4', 'C1', 'C2', 'C3', 'C4']);
  assert.deepEqual(plan.weeks.map(week => week.id), Array.from({ length: 48 }, (_, index) => 'S' + String(index + 1).padStart(2, '0')));
  assert.deepEqual(plan.milestones.map(row => row.id), ['M1', 'M2', 'M3', 'M4', 'M5', 'M6']);
  const moduleIds = new Set(plan.modules.map(module => module.id));
  const weekIds = new Set(plan.weeks.map(week => week.id));
  for (const week of plan.weeks) {
    const { title, problem, checklist, resources, challenge, pitfall } = week;
    assert.ok(title.length <= 114 && problem && challenge && pitfall, week.id);
    assert.ok(week.modules.length && week.modules.every(id => moduleIds.has(id)), week.id);
    assert.ok(checklist.length >= 3 && checklist.every(item => item.length <= 150), week.id);
    assert.ok(resources.length >= 2 && resources.some(resource => resource.cost === 'Gratuito'), week.id);
    assert.ok(resources.some(resource => /curso|vídeo|laboratório|prático/i.test(resource.format)), week.id);
    for (const resource of resources) {
      assert.equal(new URL(resource.url).protocol, 'https:');
      assert.ok(['Gratuito', 'Pago'].includes(resource.cost) && resource.name && resource.focus && resource.provider && resource.format);
    }
  }
  assert.ok(plan.milestones.every(milestone => milestone.weeks.length && milestone.weeks.every(id => weekIds.has(id))));
});

test('week tasks are idempotent, advance the plan and are included in exports', t => {
  const store = createStore(':memory:', NOW);
  t.after(store.close);
  assert.throws(() => store.command({ action: 'task.plan-week', week: 'S49' }, NOW), /indisponível/);
  assert.throws(() => store.command({ action: 'task.plan-week', week: 1 }, NOW), /semana/);
  const added = store.command({ action: 'task.plan-week', week: 'S01' }, NOW);
  const again = store.command({ action: 'task.plan-week', week: 'S01' }, NOW);
  assert.equal(again.id, added.id);
  const task = again.state.tasks.find(row => row.id === added.id);
  assert.ok(task);
  assert.equal(task.bucket, 'backlog');
  assert.equal(task.plan_week, 'S01');
  assert.equal(task.checklist.length, plan.weeks[0].checklist.length + 1);
  const result = store.command({ action: 'task.move', id: task.id, bucket: 'done' }, NOW);
  assert.match(view('trilha', result.state, { planWeek: 'S01' }), /1 de 48/);
  assert.match(view('trilha', result.state, { planWeek: 'S01' }), /Abrir tarefa/);
  const exported = store.exportData(NOW);
  assert.ok(exported.tasks.some(row => row.id === task.id && row.plan_week === 'S01'));
  assert.equal(exported.events.filter(row => row.type === 'task.created' && row.entity_id === task.id).length, 1);
  store.command({ action: 'task.archive', id: task.id }, NOW);
  assert.notEqual(store.command({ action: 'task.plan-week', week: 'S01' }, NOW).id, task.id);
});

test('the plan migration preserves tasks, objective progress and settings from an existing database', t => {
  const folder = mkdtempSync(join(tmpdir(), 'rota-plan-old-'));
  t.after(() => rmSync(folder, { recursive: true, force: true }));
  const file = join(folder, 'fixture.sqlite');
  const db = new DatabaseSync(file);
  db.exec(readFileSync(new URL('../migrations/001-initial.sql', import.meta.url), 'utf8'));
  db.exec(`CREATE TABLE schema_migrations (name TEXT PRIMARY KEY);
    INSERT INTO schema_migrations VALUES ('001-initial.sql');
    INSERT INTO app_meta VALUES ('starter_plan','1');
    INSERT INTO modules VALUES ('prep','Preparação','Teste','trilha',0);
    INSERT INTO objectives (id,module_id,title,description,minutes,status,confidence)
      VALUES ('prep-02','prep','Git','Fixture',30,'known',3);
    INSERT INTO tasks (id,objective_id,title,kind,origin,bucket,position,minutes)
      VALUES ('existing','prep-02','Tarefa já criada','study','pessoal','today',0,35);
    UPDATE settings SET rollover=4;`);
  db.close();
  const upgraded = createStore(file, NOW);
  try {
    const state = upgraded.state(NOW);
    assert.equal(state.tasks.length, 1);
    assert.equal(state.tasks[0].id, 'existing');
    assert.equal(state.tasks[0].plan_week, null);
    assert.equal(state.settings.rollover, 4);
    assert.equal(state.objectives.find(row => row.id === 'prep-02')?.confidence, 3);
    upgraded.command({ action: 'task.plan-week', week: 'S48' }, NOW);
  } finally {
    upgraded.close();
  }
  const reopened = createStore(file, NOW);
  try { assert.equal(reopened.state(NOW).tasks.length, 2); }
  finally { reopened.close(); }
});

test('week details and milestone links render through the Trilha entry point', t => {
  const store = createStore(':memory:', NOW);
  t.after(store.close);
  const state = store.state(NOW);
  const details = view('trilha', state, { planWeek: 'S30' });
  assert.match(details, /Consultar Parquet no Athena/);
  assert.match(details, /Cursos, vídeos e leituras recomendadas/);
  assert.match(details, /Alerta anti-armadilha/);
  assert.match(details, /data-action="plan-week-task" data-id="S30"/);
  const milestones = view('trilha', state, { planPanel: 'milestones' });
  assert.match(milestones, /Apresentação do Data Lake/);
  assert.match(milestones, /data-action="milestone-week" data-id="S48"/);
});
