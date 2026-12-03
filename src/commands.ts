import { randomUUID } from 'node:crypto';
import type { Database } from './database.ts';
import { addDays, weeklyCapacity } from './domain.ts';
import { ESTIMATED_WEEK_MINUTES, planWeek } from './study-plan.ts';

export const BUCKETS = ['backlog', 'week', 'today', 'focus', 'done'] as const;
const KINDS = ['study', 'practice', 'project', 'review'] as const;
const ORIGINS = ['trilha', 'roadmap', 'estágio', 'pessoal'] as const;
const STATUSES = ['pending', 'started', 'done', 'known'] as const;
const GOAL_KINDS = ['objectives', 'module', 'delivery'] as const;
export type Bucket = typeof BUCKETS[number];
export type Payload = Record<string, unknown>;
type ChecklistItem = { text: string; done: boolean };
export type Task = {
  id: string; objective_id: string | null; title: string; kind: string; origin: string;
  bucket: Bucket; position: number; planned_day: string | null; minutes: number; deferrals: number;
  checklist: string; completed_at: string | null; completed_day: string | null; archived: number; plan_week: string | null;
};
export type Goal = {
  id: string; title: string; kind: typeof GOAL_KINDS[number]; module_id: string | null;
  target: number; created_day: string; due_day: string; delivered: number; active: number;
};

export function object(value: unknown): Payload {
  if (typeof value !== 'object' || !value || Array.isArray(value)) throw new RangeError('Dados inválidos.');
  return value as Payload;
}

function word(value: unknown, limit: number, label: string) {
  if (typeof value !== 'string' || !value.trim() || value.trim().length > limit) {
    throw new RangeError('Confira o campo ' + label + '.');
  }
  return value.trim();
}

function choice<T extends string>(value: unknown, options: readonly T[], label: string): T {
  if (!options.includes(value as T)) throw new RangeError('Opção inválida em ' + label + '.');
  return value as T;
}

function integer(value: unknown, min: number, max: number, label: string): number {
  if (typeof value !== 'number' || !Number.isInteger(value) || value < min || value > max) {
    throw new RangeError('Informe um número válido em ' + label + '.');
  }
  return value;
}

function date(value: unknown) {
  const day = word(value, 10, 'data');
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || Number.isNaN(Date.parse(day)) || addDays(day, 0) !== day) {
    throw new RangeError('Informe uma data válida.');
  }
  return day;
}

function parseChecklist(value: unknown): ChecklistItem[] {
  if (!Array.isArray(value) || value.length > 30) throw new RangeError('Use até 30 itens por checklist.');
  return value.map(item => {
    const row = object(item);
    return { text: word(row.text, 150, 'checklist'), done: row.done === true };
  });
}

type Context = { db: Database; day: string; now: string };

function event({ db, day, now }: Context, type: string, id: string, payload: Payload = {}) {
  db.run('INSERT INTO events (type,entity_id,payload,occurred_at,civil_day) VALUES (?,?,?,?,?)',
    type, id, JSON.stringify(payload), now, day);
}

function task(db: Database, value: unknown): Task {
  const row = db.get<Task>('SELECT * FROM tasks WHERE id=? AND archived=0', word(value, 90, 'tarefa'));
  if (!row) throw new RangeError('Tarefa indisponível. Atualize o quadro.');
  return row;
}

function goal(db: Database, value: unknown): Goal {
  const row = db.get<Goal>('SELECT * FROM goals WHERE id=?', word(value, 90, 'meta'));
  if (!row) throw new RangeError('Meta indisponível.');
  return row;
}

function taskPosition(db: Database, bucket: Bucket) {
  return db.get<{ next: number }>('SELECT COALESCE(MAX(position)+1,0) AS next FROM tasks WHERE bucket=? AND archived=0', bucket)?.next ?? 0;
}

function taskDay(bucket: Bucket, day: string) {
  if (bucket === 'today' || bucket === 'focus') return day;
  return null;
}

function saveTask(ctx: Context, body: Payload, linkedWeek: string | null = null) {
  const { db, day } = ctx;
  const existing = body.id ? task(db, body.id) : undefined;
  const title = word(body.title, 120, 'título');
  const kind = choice(body.kind ?? existing?.kind ?? 'study', KINDS, 'tipo');
  const origin = choice(body.origin ?? existing?.origin ?? 'pessoal', ORIGINS, 'origem');
  const minutes = integer(body.minutes, 5, 1440, 'estimativa');
  const checklist = JSON.stringify(parseChecklist(body.checklist ?? JSON.parse(existing?.checklist ?? '[]')));
  if (existing) {
    db.run('UPDATE tasks SET title=?,kind=?,origin=?,minutes=?,checklist=? WHERE id=?', title, kind, origin, minutes, checklist, existing.id);
    event(ctx, 'task.updated', existing.id, { title, kind, origin, minutes, checklist: JSON.parse(checklist) });
    if (body.bucket != null && body.bucket !== existing.bucket) moveTask(ctx, { id: existing.id, bucket: body.bucket });
    return existing.id;
  }
  const objectiveId = body.objectiveId == null ? null : word(body.objectiveId, 90, 'objetivo');
  if (objectiveId && !db.get('SELECT 1 FROM objectives WHERE id=?', objectiveId)) throw new RangeError('Objetivo indisponível.');
  const requested = choice(body.bucket ?? 'backlog', BUCKETS, 'coluna');
  if (requested === 'done') throw new RangeError('Crie a tarefa antes de concluí-la.');
  const plannedDay = body.plannedDay ? date(body.plannedDay) : taskDay(requested, day);
  const id = randomUUID();
  db.run(`INSERT INTO tasks (id,objective_id,title,kind,origin,bucket,position,planned_day,minutes,checklist,plan_week)
    VALUES (?,?,?,?,?,?,?,?,?,?,?)`, id, objectiveId, title, kind, origin, requested,
    taskPosition(db, requested), plannedDay, minutes, checklist, linkedWeek);
  event(ctx, 'task.created', id, { objectiveId, title, kind, origin, bucket: requested, plannedDay, minutes, planWeek: linkedWeek });
  return id;
}

function addPlanWeekTask(ctx: Context, weekId: unknown) {
  const week = planWeek(weekId);
  const existing = ctx.db.get<{ id: string }>('SELECT id FROM tasks WHERE plan_week=? AND archived=0', week.id);
  if (existing) return existing.id;
  const checklist = [...week.checklist, 'Concluir e documentar o entregável'].map(text => ({ text, done: false }));
  return saveTask(ctx, {
    title: week.id + ' · ' + week.title, kind: 'practice', origin: 'trilha',
    bucket: 'backlog', minutes: ESTIMATED_WEEK_MINUTES, checklist
  }, week.id);
}

function orderForMove(db: Database, id: string, bucket: Bucket, before: unknown) {
  const rows = db.all<{ id: string }>('SELECT id FROM tasks WHERE bucket=? AND archived=0 AND id<>? ORDER BY position,id', bucket, id);
  const ids = rows.map(row => row.id);
  const index = before == null ? ids.length : ids.indexOf(word(before, 90, 'posição'));
  if (index < 0) throw new RangeError('A posição mudou. Atualize o quadro e tente de novo.');
  ids.splice(index, 0, id);
  return ids;
}

function moveTask(ctx: Context, body: Payload, defer = false) {
  const { db, day, now } = ctx;
  const existing = task(db, body.id);
  const bucket = defer ? 'week' : choice(body.bucket, BUCKETS, 'coluna');
  if (defer && existing.bucket === 'done') throw new RangeError('Reabra a tarefa antes de adiar.');
  if (body.before === existing.id && bucket === existing.bucket) return existing.id;
  const order = orderForMove(db, existing.id, bucket, body.before);
  const plannedDay = defer ? addDays(day, 1) : bucket === 'done' || bucket === existing.bucket
    ? existing.planned_day : taskDay(bucket, day);
  const done = bucket === 'done';
  const completedNow = done && existing.bucket !== 'done';
  db.run(`UPDATE tasks SET bucket=?,planned_day=?,deferrals=deferrals+?,completed_at=?,completed_day=? WHERE id=?`,
    bucket, plannedDay, Number(defer), done ? existing.completed_at ?? now : null,
    done ? existing.completed_day ?? day : null, existing.id);
  order.forEach((id, position) => db.run('UPDATE tasks SET position=? WHERE id=?', position, id));
  const type = defer ? 'task.deferred' : completedNow ? 'task.completed' : 'task.moved';
  event(ctx, type, existing.id, { from: existing.bucket, to: bucket, plannedDay, position: order.indexOf(existing.id) });
  return existing.id;
}

function objectiveStatus(ctx: Context, body: Payload) {
  const { db, day } = ctx;
  const id = word(body.id, 90, 'objetivo');
  const objective = db.get<{ title: string; status: string; origin: string; finished_day: string | null }>(
    'SELECT o.*,m.origin FROM objectives o JOIN modules m ON m.id=o.module_id WHERE o.id=?', id);
  if (!objective) throw new RangeError('Objetivo indisponível.');
  const status = choice(body.status, STATUSES, 'status');
  const confidence = status === 'known' ? integer(body.confidence, 1, 3, 'confiança') : null;
  const finished = status === 'done' ? objective.finished_day ?? day : null;
  db.run('UPDATE objectives SET status=?,confidence=?,finished_day=? WHERE id=?', status, confidence, finished, id);
  event(ctx, 'objective.status', id, { from: objective.status, status, confidence });
  const openReview = db.get('SELECT 1 FROM tasks WHERE objective_id=? AND kind=? AND archived=0 AND bucket<>?', id, 'review', 'done');
  if (confidence === 1 && !openReview) {
    saveTask(ctx, { title: 'Revisar: ' + objective.title, objectiveId: id, kind: 'review', origin: objective.origin,
      minutes: 20, bucket: 'week', plannedDay: addDays(day, 1) });
  }
  return id;
}

function saveGoal(ctx: Context, body: Payload) {
  const { db, day } = ctx;
  const existing = body.id ? goal(db, body.id) : undefined;
  const active = body.active === false ? 0 : 1;
  if (active && !existing?.active && (db.get<{ count: number }>('SELECT COUNT(*) AS count FROM goals WHERE active=1')?.count ?? 0) >= 3) {
    throw new RangeError('Três metas já estão ativas. Arquive uma para abrir espaço.');
  }
  const title = word(body.title, 120, 'título');
  const kind = choice(body.kind, GOAL_KINDS, 'tipo');
  const due = date(body.due);
  const moduleId = kind === 'module' ? word(body.moduleId, 90, 'módulo') : null;
  const moduleCount = db.get<{ count: number }>('SELECT COUNT(*) AS count FROM objectives WHERE module_id=?', moduleId)?.count ?? 0;
  if (kind === 'module' && !moduleCount) throw new RangeError('Selecione um módulo válido.');
  const target = kind === 'module' ? moduleCount : kind === 'delivery' ? 1 : integer(body.target, 1, 500, 'quantidade');
  const id = existing?.id ?? randomUUID();
  db.run(`INSERT INTO goals (id,title,kind,module_id,target,created_day,due_day,delivered,active) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title,kind=excluded.kind,module_id=excluded.module_id,
    target=excluded.target,due_day=excluded.due_day,delivered=excluded.delivered,active=excluded.active`,
    id, title, kind, moduleId, target, existing?.created_day ?? day, due, kind === existing?.kind ? existing.delivered : 0, active);
  event(ctx, existing ? 'goal.updated' : 'goal.created', id, { kind, due, target, active });
  return id;
}

function settings(ctx: Context, body: Payload) {
  const rollover = integer(body.rollover, 0, 23, 'virada do dia');
  const weeklyTarget = integer(body.weeklyTarget, 1, 56, 'meta semanal');
  if (!Array.isArray(body.availability)) throw new RangeError('Informe a disponibilidade da semana.');
  weeklyCapacity(body.availability);
  ctx.db.run('UPDATE settings SET rollover=?,weekly_target=?,availability=? WHERE id=1', rollover, weeklyTarget, JSON.stringify(body.availability));
  event(ctx, 'settings.updated', '1', { rollover, weeklyTarget, availability: body.availability });
  return 'settings';
}

export function dispatch(ctx: Context, body: Payload): string {
  const { db } = ctx;
  switch (body.action) {
    case 'task.save': return saveTask(ctx, body);
    case 'task.plan-week': return addPlanWeekTask(ctx, body.week);
    case 'task.move': return moveTask(ctx, body);
    case 'task.defer': return moveTask(ctx, body, true);
    case 'task.archive': {
      const row = task(db, body.id);
      db.run('UPDATE tasks SET archived=1 WHERE id=?', row.id);
      event(ctx, 'task.archived', row.id);
      return row.id;
    }
    case 'task.pull': {
      const rows = db.all<{ id: string }>("SELECT id FROM tasks WHERE bucket='backlog' AND archived=0 ORDER BY position,id LIMIT 2");
      for (const { id } of rows) moveTask(ctx, { id, bucket: 'today' });
      return 'backlog';
    }
    case 'objective.status': return objectiveStatus(ctx, body);
    case 'goal.save': return saveGoal(ctx, body);
    case 'goal.archive':
    case 'goal.deliver': {
      const row = goal(db, body.id);
      if (body.action === 'goal.deliver' && (row.kind !== 'delivery' || !row.active)) throw new RangeError('Esta meta não está aberta para entrega.');
      if (body.action === 'goal.deliver') db.run('UPDATE goals SET delivered=? WHERE id=?', Number(!row.delivered), row.id);
      else db.run('UPDATE goals SET active=0 WHERE id=?', row.id);
      event(ctx, body.action === 'goal.deliver' ? 'goal.delivery.changed' : 'goal.archived', row.id);
      return row.id;
    }
    case 'settings.save': return settings(ctx, body);
    default: throw new RangeError('Ação desconhecida.');
  }
}
