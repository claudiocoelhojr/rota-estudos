import { catalog, importCatalog } from './catalog.ts';
import { dispatch, object } from './commands.ts';
import type { Goal, Task } from './commands.ts';
import { openDatabase } from './database.ts';
import type { Database } from './database.ts';
import { addDays, civilDate, goalForecast, studyStreak, weeklyCapacity, weekStart } from './domain.ts';

type Settings = { rollover: number; availability: string; weekly_target: number };
type Objective = {
  id: string; module_id: string; origin: string; title: string; description: string; url: string | null;
  minutes: number; status: string; confidence: number | null; finished_day: string | null;
};
type EventRow = {
  id: number; type: string; entity_id: string; payload: string; occurred_at: string; civil_day: string;
};

function getSettings(db: Database) {
  const settings = db.get<Settings>('SELECT rollover,availability,weekly_target FROM settings WHERE id=1');
  if (!settings) throw new Error('Configuração inicial ausente.');
  return { ...settings, availability: JSON.parse(settings.availability) as number[] };
}

function seedStarterPlan(db: Database, now: Date) {
  db.transaction(() => {
    if (db.get("SELECT 1 FROM app_meta WHERE key='starter_plan'")) return;
    const day = civilDate(now, getSettings(db).rollover);
    const ctx = { db, day, now: now.toISOString() };
    const starterTasks = [
      ['Criar uma branch e abrir um PR', 'prep-02', 'today', 45, 'practice'],
      ['Praticar funções em Python', 'py-04', 'today', 45, 'study'],
      ['Revisar cardinalidade dos JOINs', 'sql-03', 'week', 55, 'practice'],
      ['Ler e gravar arquivos CSV e JSON', 'py-06', 'backlog', 60, 'practice'],
      ['Praticar DDL no Databricks', 'sql-07', 'backlog', 60, 'practice'],
      ['Consultar uma API pública', 'py-09', 'backlog', 75, 'project']
    ] as const;
    for (const [title, objectiveId, bucket, minutes, kind] of starterTasks) {
      dispatch(ctx, { action: 'task.save', title, objectiveId, bucket, minutes, kind, origin: 'trilha' });
    }
    dispatch(ctx, { action: 'goal.save', title: 'Concluir o módulo de Python', kind: 'module', moduleId: 'py', due: addDays(day, 56) });
    db.run("INSERT INTO app_meta VALUES ('starter_plan','1')");
  });
}

function getTasks(db: Database) {
  return db.all<Task>('SELECT * FROM tasks WHERE archived=0 ORDER BY bucket,position,id')
    .map(row => ({ ...row, checklist: JSON.parse(row.checklist) as Array<{ text: string; done: boolean }> }));
}

function readGoals(db: Database, objectives: Objective[], day: string) {
  const goals = db.all<Goal>('SELECT * FROM goals ORDER BY active DESC,created_day,id');
  return goals.map(goal => {
    const candidates = objectives.filter(row => goal.kind === 'module' ? row.module_id === goal.module_id : true);
    const completions = candidates.filter(row => row.status === 'done' && row.finished_day &&
      (goal.kind === 'module' || row.finished_day >= goal.created_day));
    const done = goal.kind === 'delivery' ? goal.delivered : completions.length +
      (goal.kind === 'module' ? candidates.filter(row => row.status === 'known').length : 0);
    const observationStart = [addDays(day, -27), goal.created_day].sort()[1];
    const observations = goal.kind === 'delivery' ? 0 : completions.filter(row => row.finished_day! >= observationStart).length;
    const forecast = goalForecast({ target: goal.target, done, created: goal.created_day,
      due: goal.due_day, today: day, observations });
    return { ...goal, done, ...forecast };
  });
}

function activityByDay(db: Database) {
  const rows = db.all<{ day: string; count: number }>(`
    SELECT civil_day AS day,COUNT(DISTINCT entity_id) AS count FROM events
    WHERE type='task.completed' GROUP BY civil_day ORDER BY civil_day
  `);
  return Object.fromEntries(rows.map(row => [row.day, row.count]));
}

function dashboardMetrics(db: Database, tasks: ReturnType<typeof getTasks>, objectives: Objective[], day: string) {
  const start = weekStart(day);
  const end = addDays(start, 6);
  const planned = tasks.filter(row => row.bucket === 'week' && !row.planned_day ||
    row.planned_day != null && row.planned_day >= start && row.planned_day <= end);
  const activity = activityByDay(db);
  const days = Object.keys(activity);
  return {
    activity, streak: studyStreak(days, day),
    week: { start, end, planned: planned.length,
      plannedMinutes: planned.reduce((total, row) => total + row.minutes, 0),
      completedTasks: tasks.filter(row => row.completed_day != null && row.completed_day >= start && row.completed_day <= end).length,
      objectivesDone: objectives.filter(row => row.finished_day != null && row.finished_day >= start && row.finished_day <= end).length }
  };
}

function getState(db: Database, now: Date) {
  const settings = getSettings(db);
  const day = civilDate(now, settings.rollover);
  const tasks = getTasks(db);
  const objectives = db.all<Objective>(`
    SELECT o.*,m.origin FROM objectives o JOIN modules m ON m.id=o.module_id ORDER BY m.position,o.id
  `);
  return {
    day, tomorrow: addDays(day, 1), settings, tasks, objectives, goals: readGoals(db, objectives, day),
    generatedAt: now.toISOString(), capacity: weeklyCapacity(settings.availability),
    ...dashboardMetrics(db, tasks, objectives, day),
    modules: db.all('SELECT * FROM modules ORDER BY position'),
    dependencies: db.all('SELECT * FROM dependencies ORDER BY objective_id,requires_id'),
    resources: db.all('SELECT * FROM resources ORDER BY title'),
    objectiveResources: db.all('SELECT * FROM objective_resources ORDER BY objective_id,resource_id'),
    sources: { version: catalog.version, trilha: catalog.trilhaUrl, roadmap: catalog.roadmapUrl }
  };
}

function getExport(db: Database, now: Date) {
  const data = getState(db, now);
  const events = db.all<EventRow>('SELECT * FROM events ORDER BY id')
    .map(row => ({ ...row, payload: JSON.parse(row.payload) as unknown }));
  return {
    exportedAt: now.toISOString(), seedVersion: catalog.version, sources: data.sources, settings: [data.settings],
    modules: data.modules, objectives: data.objectives, dependencies: data.dependencies, resources: data.resources,
    objectiveResources: data.objectiveResources, goals: data.goals, events,
    tasks: db.all<Task>('SELECT * FROM tasks ORDER BY id').map(row => ({ ...row, checklist: JSON.parse(row.checklist) as unknown }))
  };
}

export function createStore(path: string, created = new Date()) {
  const db = openDatabase(path);
  importCatalog(db);
  seedStarterPlan(db, created);
  return {
    state: (now = new Date()) => getState(db, now),
    exportData: (now = new Date()) => getExport(db, now),
    importCatalog: () => importCatalog(db),
    getCredential: () => db.get<{ value: string }>("SELECT value FROM app_meta WHERE key='password'")?.value,
    setCredential: (value: string) => db.run("INSERT INTO app_meta VALUES ('password',?)", value),
    command(input: unknown, now = new Date()) {
      return db.transaction(() => {
        const day = civilDate(now, getSettings(db).rollover);
        const id = dispatch({ db, day, now: now.toISOString() }, object(input));
        return { id, state: getState(db, now) };
      });
    },
    close: db.close
  };
}
