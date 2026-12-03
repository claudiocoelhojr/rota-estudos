import { createServer } from 'node:http';
import type { IncomingMessage, ServerResponse } from 'node:http';
import { randomBytes } from 'node:crypto';
import { mkdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createAuth, passwordHash, sameValue, sessionCookie, sessionId, verifyPassword } from './auth.ts';
import { createStore } from './store.ts';
import { object } from './commands.ts';
import { encodeCsv } from './export.ts';

const ASSETS = new Map([
  ['/', ['index.html', 'text/html; charset=utf-8']],
  ['/offline.html', ['offline.html', 'text/html; charset=utf-8']],
  ['/style.css', ['style.css', 'text/css; charset=utf-8']],
  ['/app.js', ['app.js', 'text/javascript; charset=utf-8']],
  ['/components.js', ['components.js', 'text/javascript; charset=utf-8']],
  ['/views.js', ['views.js', 'text/javascript; charset=utf-8']],
  ['/study-plan.js', ['study-plan.js', 'text/javascript; charset=utf-8']],
  ['/study-plan.json', ['study-plan.json', 'application/json; charset=utf-8']],
  ['/editors.js', ['editors.js', 'text/javascript; charset=utf-8']],
  ['/board.js', ['board.js', 'text/javascript; charset=utf-8']],
  ['/offline.js', ['offline.js', 'text/javascript; charset=utf-8']],
  ['/sw.js', ['sw.js', 'text/javascript; charset=utf-8']]
]);
const CSP = "default-src 'self'; object-src 'none'; base-uri 'none'; frame-ancestors 'none'; form-action 'self'";

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function json(res: ServerResponse, status: number, value: unknown) {
  res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' });
  res.end(JSON.stringify(value));
}

async function readBody(req: IncomingMessage) {
  if (!req.headers['content-type']?.startsWith('application/json')) throw new HttpError(415, 'Formato de dados inválido.');
  const chunks: Buffer[] = [];
  let length = 0;
  for await (const chunk of req) {
    length += chunk.length;
    if (length > 24_000) throw new HttpError(413, 'O tamanho dos dados excedeu o limite.');
    chunks.push(chunk);
  }
  try {
    return object(JSON.parse(Buffer.concat(chunks).toString('utf8')));
  } catch {
    throw new HttpError(400, 'Dados inválidos.');
  }
}

function asset(res: ServerResponse, path: string, head = false) {
  const file = ASSETS.get(path);
  if (!file) return false;
  const data = readFileSync(new URL('../public/' + file[0], import.meta.url));
  res.writeHead(200, { 'Content-Type': file[1], 'Cache-Control': 'no-cache', 'Content-Length': data.length });
  res.end(head ? undefined : data);
  return true;
}

type ServerOptions = { path: string; password?: string; onSetup?: (code: string) => void };

export function createApplication({ path, password, onSetup }: ServerOptions) {
  const store = createStore(path);
  const auth = createAuth();
  if (password && !store.getCredential()) store.setCredential(passwordHash(password));
  let bootstrap = store.getCredential() ? '' : randomBytes(8).toString('hex');
  if (bootstrap) onSetup?.(bootstrap);

  async function signIn(req: IncomingMessage, res: ServerResponse, setup: boolean) {
    if (!auth.allowedAttempt()) {
      res.setHeader('Retry-After', '60');
      throw new HttpError(429, 'Muitas tentativas. Aguarde um minuto.');
    }
    const body = await readBody(req);
    if (typeof body.password !== 'string') throw new RangeError('Informe a senha.');
    const credential = store.getCredential();
    if (setup) {
      if (credential || !bootstrap || typeof body.code !== 'string' || !sameValue(bootstrap, body.code.trim())) {
        throw new HttpError(403, 'Código de configuração inválido. Confira o terminal do Rota.');
      }
      store.setCredential(passwordHash(body.password));
      bootstrap = '';
    } else if (!credential || !verifyPassword(body.password, credential)) {
      throw new HttpError(401, 'Senha incorreta.');
    }
    res.setHeader('Set-Cookie', sessionCookie(auth.issue()));
    return json(res, 200, { authenticated: true });
  }

  async function handle(req: IncomingMessage, res: ServerResponse) {
    const port = req.socket.localPort;
    const host = req.headers.host ?? '';
    if (![('127.0.0.1:' + port), ('localhost:' + port)].includes(host)) throw new HttpError(403, 'Acesso local apenas.');
    if (req.method === 'POST' && req.headers.origin !== 'http://' + host) throw new HttpError(403, 'Origem inválida.');
    const path = new URL(req.url ?? '/', 'http://' + host).pathname;
    const token = sessionId(req.headers.cookie);
    const authenticated = auth.valid(token);
    if (req.method === 'GET' && path === '/api/session') return json(res, 200, { authenticated, firstTime: !!bootstrap });
    if (req.method === 'POST' && ['/api/login', '/api/setup'].includes(path)) return signIn(req, res, path.endsWith('setup'));
    if (req.method === 'POST' && path === '/api/logout') {
      auth.revoke(token);
      res.setHeader('Set-Cookie', sessionCookie('', true));
      return json(res, 200, { authenticated: false });
    }
    if (!path.startsWith('/api/')) {
      if (['GET', 'HEAD'].includes(req.method ?? '') && asset(res, path, req.method === 'HEAD')) return;
      throw new HttpError(404, 'Página indisponível.');
    }
    if (!authenticated) throw new HttpError(401, 'Entre para continuar.');
    if (req.method === 'GET' && path === '/api/state') return json(res, 200, store.state());
    if (req.method === 'POST' && path === '/api/command') return json(res, 200, store.command(await readBody(req)));
    if (req.method === 'GET' && ['/api/export.json', '/api/export.csv'].includes(path)) return sendExport(res, path, store);
    throw new HttpError(404, 'Ação indisponível.');
  }

  const server = createServer((req, res) => {
    res.setHeader('Content-Security-Policy', CSP);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'no-referrer');
    handle(req, res).catch((error: unknown) => {
      if (res.headersSent) return res.destroy();
      if (error instanceof HttpError) return json(res, error.status, { error: error.message });
      if (error instanceof RangeError) return json(res, 400, { error: error.message });
      console.error(error);
      return json(res, 500, { error: 'Ocorreu um erro ao salvar. Atualize e tente de novo.' });
    });
  });
  server.on('close', () => store.close());
  return server;
}

function sendExport(res: ServerResponse, path: string, store: ReturnType<typeof createStore>) {
  const csv = path.endsWith('.csv');
  const data = store.exportData();
  res.writeHead(200, { 'Content-Type': csv ? 'text/csv; charset=utf-8' : 'application/json; charset=utf-8',
    'Content-Disposition': 'attachment; filename="rota-estudos.' + (csv ? 'csv' : 'json') + '"', 'Cache-Control': 'no-store' });
  res.end(csv ? '\uFEFF' + encodeCsv(data) : JSON.stringify(data, null, 2));
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const path = resolve(process.env.ROTA_DB ?? 'data/rota.sqlite');
  const port = Number(process.env.ROTA_PORT ?? '3000');
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('ROTA_PORT deve ser uma porta entre 1 e 65535.');
  mkdirSync(dirname(path), { recursive: true });
  const server = createApplication({ path, password: process.env.ROTA_PASSWORD,
    onSetup: code => console.log('Código de configuração inicial: ' + code) });
  server.listen(port, '127.0.0.1', () => console.log('Rota disponível em http://127.0.0.1:' + port));
}
