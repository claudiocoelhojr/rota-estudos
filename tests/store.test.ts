import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createStore } from '../src/store.ts';

const NOW = new Date('2026-12-02T20:00:00Z');

test('seed imports twice with stable IDs and preserves objective progress', t => {
  const store = createStore(':memory:', NOW);
  t.after(() => store.close());
  const initial = store.state(NOW);
  assert.equal(initial.objectives.filter(row => row.origin === 'trilha').length, 56);
  assert.equal(initial.objectives.length, 67);
  store.command({ action: 'objective.status', id: 'py-04', status: 'known', confidence: 1 }, NOW);
  store.importCatalog();
  store.importCatalog();
  const updated = store.state(NOW);
  assert.equal(initial.objectives.length, updated.objectives.length);
  assert.equal(initial.dependencies.length, updated.dependencies.length);
  assert.equal(updated.objectives.find(row => row.id === 'py-04')?.status, 'known');
  assert.equal(updated.tasks.filter(row => row.objective_id === 'py-04' && row.kind === 'review').length, 1);
});

test('task reorder, deferral and completion update state and leave an audit trail', t => {
  const store = createStore(':memory:', NOW);
  t.after(() => store.close());
  const { id } = store.command({ action: 'task.save', title: 'Estudar CTEs', bucket: 'today', minutes: 40 }, NOW);
  const next = store.state(NOW).tasks.find(row => row.bucket === 'today' && row.id !== id);
  assert.ok(next);
  store.command({ action: 'task.move', id, bucket: 'today', before: next.id }, NOW);
  assert.equal(store.state(NOW).tasks.find(row => row.bucket === 'today')?.id, id);
  assert.throws(() => store.command({ action: 'task.move', id, bucket: 'focus', before: next.id }, NOW));
  for (let count = 0; count < 3; count++) store.command({ action: 'task.defer', id }, NOW);
  assert.equal(store.state(NOW).tasks.find(row => row.id === id)?.deferrals, 3);
  assert.equal(store.state(NOW).tasks.find(row => row.id === id)?.planned_day, '2026-12-03');
  store.command({ action: 'task.move', id, bucket: 'done' }, NOW);
  store.command({ action: 'task.move', id, bucket: 'done' }, NOW);
  assert.equal(store.exportData().events.filter(row => row.entity_id === id && row.type === 'task.completed').length, 1);
  assert.equal(store.state(NOW).activity['2026-12-02'], 1);
});

test('goals limit active entries and settings validate dates and capacity', t => {
  const store = createStore(':memory:', NOW);
  t.after(() => store.close());
  const draft = { action: 'goal.save', title: 'Projeto público', kind: 'delivery', due: '2026-12-15' };
  const { id } = store.command(draft, NOW);
  store.command({ ...draft, title: 'Outro projeto' }, NOW);
  assert.throws(() => store.command(draft, NOW), /Três metas/);
  store.command({ action: 'goal.deliver', id }, NOW);
  assert.equal(store.state(NOW).goals.find(row => row.id === id)?.percent, 100);
  assert.throws(() => store.command({ action: 'settings.save', rollover: 2, weeklyTarget: 2, availability: [0, 0] }, NOW));
  assert.equal(store.state(NOW).capacity, 600);
  assert.throws(() => store.command({ ...draft, due: '2027-02-30' }, NOW));
});
