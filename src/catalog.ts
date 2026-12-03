import { readFileSync } from 'node:fs';
import type { Database } from './database.ts';

type ObjectiveSeed = {
  id: string; title: string; description: string; minutes: number; url: string | null;
  verifiedAt: string | null; requires: string[]; resources: string[];
};
type ModuleSeed = { id: string; title: string; description: string; origin: string; order: number; objectives: ObjectiveSeed[] };
type ResourceSeed = { id: string; title: string; url: string; format: string; language: string; signal: string; note: string; cost: string; verifiedAt: string | null };
type Catalog = { version: number; trilhaUrl: string; roadmapUrl: string; modules: ModuleSeed[]; resources: ResourceSeed[] };

export const catalog: Catalog = JSON.parse(readFileSync(new URL('../seed/catalog.json', import.meta.url), 'utf8'));

export function importCatalog(db: Database) {
  db.transaction(() => {
    for (const module of catalog.modules) {
      db.run(`
        INSERT INTO modules (id,title,description,origin,position) VALUES (?,?,?,?,?)
        ON CONFLICT(id) DO UPDATE SET title=excluded.title, description=excluded.description,
          origin=excluded.origin, position=excluded.position
      `, module.id, module.title, module.description, module.origin, module.order);
      for (const objective of module.objectives) saveObjective(db, module.id, objective);
    }
    for (const resource of catalog.resources) saveResource(db, resource);
    for (const module of catalog.modules) {
      for (const objective of module.objectives) replaceLinks(db, objective);
    }
  });
}

function saveObjective(db: Database, moduleId: string, objective: ObjectiveSeed) {
  db.run(`
    INSERT INTO objectives (id,module_id,title,description,url,verified_at,minutes) VALUES (?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET module_id=excluded.module_id, title=excluded.title,
      description=excluded.description, url=excluded.url, verified_at=excluded.verified_at, minutes=excluded.minutes
  `, objective.id, moduleId, objective.title, objective.description, objective.url, objective.verifiedAt, objective.minutes);
}

function saveResource(db: Database, resource: ResourceSeed) {
  db.run(`
    INSERT INTO resources(id,title,url,format,language,signal,note,cost,verified_at) VALUES (?,?,?,?,?,?,?,?,?)
    ON CONFLICT(id) DO UPDATE SET title=excluded.title, url=excluded.url, format=excluded.format,
      language=excluded.language, signal=excluded.signal, note=excluded.note, cost=excluded.cost, verified_at=excluded.verified_at
  `, resource.id, resource.title, resource.url, resource.format, resource.language, resource.signal, resource.note, resource.cost, resource.verifiedAt);
}

function replaceLinks(db: Database, objective: ObjectiveSeed) {
  db.run('DELETE FROM dependencies WHERE objective_id = ?', objective.id);
  db.run('DELETE FROM objective_resources WHERE objective_id = ?', objective.id);
  for (const parent of objective.requires) db.run('INSERT INTO dependencies VALUES (?,?)', objective.id, parent);
  for (const resource of objective.resources) db.run('INSERT INTO objective_resources VALUES (?,?)', objective.id, resource);
}
