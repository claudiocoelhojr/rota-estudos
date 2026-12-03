import { readFileSync, readdirSync } from 'node:fs';
import { DatabaseSync } from 'node:sqlite';
import type { SQLInputValue } from 'node:sqlite';

export function openDatabase(path: string) {
  const db = new DatabaseSync(path);
  db.exec('PRAGMA busy_timeout = 3000; PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON');
  const run = (query: string, ...values: SQLInputValue[]) => db.prepare(query).run(...values);
  const get = <T>(query: string, ...values: SQLInputValue[]) => db.prepare(query).get(...values) as T | undefined;
  const all = <T>(query: string, ...values: SQLInputValue[]) => db.prepare(query).all(...values) as T[];

  function transaction<T>(work: () => T): T {
    db.exec('BEGIN IMMEDIATE');
    try {
      const result = work();
      db.exec('COMMIT');
      return result;
    } catch (error) {
      db.exec('ROLLBACK');
      throw error;
    }
  }

  db.exec('CREATE TABLE IF NOT EXISTS schema_migrations (name TEXT PRIMARY KEY)');
  const folder = new URL('../migrations/', import.meta.url);
  for (const name of readdirSync(folder).filter(name => name.endsWith('.sql')).sort()) {
    transaction(() => {
      if (get('SELECT 1 FROM schema_migrations WHERE name = ?', name)) return;
      db.exec(readFileSync(new URL(name, folder), 'utf8'));
      run('INSERT INTO schema_migrations (name) VALUES (?)', name);
    });
  }
  return { run, get, all, transaction, close: () => db.close() };
}

export type Database = ReturnType<typeof openDatabase>;
