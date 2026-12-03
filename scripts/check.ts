import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';

for (const folder of ['src', 'public', 'scripts', 'tests', 'seed', 'migrations']) {
  for (const name of readdirSync(folder)) {
    const path = join(folder, name);
    const content = readFileSync(path, 'utf8');
    if (content.split(/\r?\n/).some(line => /[\t ]+$|^(<<<<<<< |=======\s*$|>>>>>>> )/.test(line))) {
      throw new Error('Espaços finais ou conflito em ' + path);
    }
    if (/\.(ts|js)$/.test(name)) {
      const check = spawnSync(process.execPath, ['--check', path], { stdio: 'inherit' });
      if (check.status !== 0) process.exit(check.status ?? 1);
    }
    if (name.endsWith('.json')) JSON.parse(content);
  }
}
console.log('Sintaxe e formatação verificadas.');
