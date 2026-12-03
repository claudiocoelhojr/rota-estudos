import assert from 'node:assert/strict';
import { once } from 'node:events';
import { test } from 'node:test';
import { encodeCsv } from '../src/export.ts';
import { createApplication } from '../src/server.ts';

test('first-time setup, state changes, exports and logout work over HTTP', async t => {
  let setupCode = '';
  const server = createApplication({ path: ':memory:', onSetup: code => { setupCode = code; } });
  server.listen(0, '127.0.0.1');
  await once(server, 'listening');
  t.after(() => new Promise<void>((resolve, reject) => server.close(error => error ? reject(error) : resolve())));
  const address = server.address();
  assert.ok(address && typeof address === 'object');
  const origin = `http://127.0.0.1:${address.port}`;
  let cookie = '';
  const post = (path: string, body: object, from = origin) => fetch(origin + path, {
    method: 'POST', headers: { origin: from, 'Content-Type': 'application/json', cookie },
    body: JSON.stringify(body)
  });

  assert.equal((await fetch(origin + '/api/state')).status, 401);
  const session = await fetch(origin + '/api/session').then(response => response.json());
  assert.deepEqual(session, { authenticated: false, firstTime: true });
  assert.equal((await post('/api/setup', { code: 'incorrect', password: 'isolated QA password' })).status, 403);
  assert.equal((await post('/api/setup', { code: setupCode, password: 'isolated QA password' }, 'https://example.org')).status, 403);
  const setup = await post('/api/setup', { code: setupCode, password: 'isolated QA password' });
  assert.equal(setup.status, 200);
  const setCookie = setup.headers.get('set-cookie') ?? '';
  assert.match(setCookie, /HttpOnly; SameSite=Strict/);
  cookie = setCookie.split(';')[0];
  assert.equal((await post('/api/setup', { code: setupCode, password: 'replacement password' })).status, 403);

  const created = await post('/api/command', { action: 'task.save', bucket: 'today', title: '=Fixture', minutes: 25 });
  assert.equal(created.status, 200);
  const task = await created.json();
  const completed = await post('/api/command', { action: 'task.move', id: task.id, bucket: 'done' });
  assert.equal(completed.status, 200);
  const changedState = await fetch(origin + '/api/state', { headers: { cookie } });
  assert.equal(changedState.headers.get('cache-control'), 'no-store');
  const changed = await changedState.json();
  assert.equal(changed.tasks.find(row => row.id === task.id).bucket, 'done');
  const csv = await fetch(origin + '/api/export.csv', { headers: { cookie } });
  assert.match(csv.headers.get('content-type') ?? '', /text\/csv/);
  assert.match(await csv.text(), /"'=Fixture"/);
  const json = await fetch(origin + '/api/export.json', { headers: { cookie } }).then(response => response.json());
  assert.ok(json.events.some(row => row.type === 'task.completed'));
  assert.ok(!Object.hasOwn(json, 'password'));
  assert.equal((await post('/api/logout', {})).status, 200);
  assert.equal((await fetch(origin + '/api/state', { headers: { cookie } })).status, 401);
  assert.equal((await post('/api/login', { password: 'isolated QA password' })).status, 200);

  for (const path of ['/', '/style.css', '/editors.js', '/sw.js', '/offline.html']) {
    assert.equal((await fetch(origin + path)).status, 200, path);
  }
  const plan = await fetch(origin + '/study-plan.json');
  assert.match(plan.headers.get('content-type') ?? '', /^application\/json/);
  assert.equal((await plan.json()).weeks.length, 48);
  assert.equal((await fetch(origin + '/study-plan.js')).status, 200);
});

test('CSV supports structured values and protects formula-like text', () => {
  const csv = encodeCsv({ source: 'rota', tasks: [{ title: 'A;"B"', minutes: 10, checklist: [{ text: 'x', done: true }] }, { title: '  @X' }] });
  assert.match(csv, /"A;""B"""/);
  assert.match(csv, /"'  @X"/);
  assert.match(csv, /""done"":true/);
});
