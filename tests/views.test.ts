import assert from 'node:assert/strict';
import { test } from 'node:test';
import { view } from '../public/views.js';
import { createStore } from '../src/store.ts';

test('all six routes render from real data and escape task text', t => {
  const now = new Date('2026-12-02T18:00:00Z');
  const store = createStore(':memory:', now);
  t.after(() => store.close());
  store.command({ action: 'task.save', title: '<img onerror="fixture">', bucket: 'today', minutes: 45 }, now);
  const state = store.state(now);
  const screens = [['hoje', 'Hoje'], ['quadro', 'Quadro'], ['trilha', 'Trilha'],
    ['metas', 'Metas'], ['progresso', 'Progresso'], ['ajustes', 'Ajustes']];
  for (const [route, title] of screens) {
    assert.ok(view(route, state, { module: 'prep', trailMode: 'list' }).includes(`<h1>${title}</h1>`));
  }
  const today = view('hoje', state, {});
  assert.ok(today.includes('&lt;img onerror=&quot;fixture&quot;&gt;'));
  assert.ok(!today.includes('<img'));
  const trail = view('trilha', state, { trailSource: 'catalog', module: 'py', trailMode: 'map' });
  assert.ok(trail.includes('dependency-node'));
  assert.ok(trail.includes('Coleções'));
  assert.ok(view('ajustes', state, {}).includes('/api/export.csv'));
});
