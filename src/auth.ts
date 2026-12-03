import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

const SESSION_MS = 7 * 24 * 60 * 60 * 1000;
const ATTEMPT_WINDOW = 60_000;
const MAX_ATTEMPTS = 8;

export function sameValue(first: string, second: string) {
  const left = Buffer.from(first);
  const right = Buffer.from(second);
  return left.length === right.length && timingSafeEqual(left, right);
}

export function passwordHash(password: string) {
  if (password.length < 12 || password.length > 128) throw new RangeError('Use uma senha com 12 a 128 caracteres.');
  const salt = randomBytes(16).toString('hex');
  return salt + ':' + scryptSync(password, salt, 64).toString('hex');
}

export function verifyPassword(password: string, stored: string) {
  const [salt, digest] = stored.split(':');
  return password.length <= 128 && !!salt && !!digest &&
    sameValue(scryptSync(password, salt, 64).toString('hex'), digest);
}

export function sessionId(cookie = '') {
  return cookie.split(';').map(part => part.trim()).find(part => part.startsWith('rota_session='))?.slice(13) ?? '';
}

export function sessionCookie(token: string, clear = false) {
  return 'rota_session=' + token + '; Path=/; HttpOnly; SameSite=Strict; Max-Age=' + (clear ? 0 : SESSION_MS / 1000);
}

export function createAuth() {
  const tokens = new Map<string, number>();
  let attempts: number[] = [];
  return {
    allowedAttempt(now = Date.now()) {
      attempts = attempts.filter(time => time > now - ATTEMPT_WINDOW);
      if (attempts.length >= MAX_ATTEMPTS) return false;
      attempts.push(now);
      return true;
    },
    issue(now = Date.now()) {
      for (const [token, expiry] of tokens) if (expiry <= now) tokens.delete(token);
      const token = randomBytes(32).toString('hex');
      tokens.set(token, now + SESSION_MS);
      attempts = [];
      return token;
    },
    valid(token: string, now = Date.now()) {
      return (tokens.get(token) ?? 0) > now;
    },
    revoke(token: string) {
      tokens.delete(token);
    }
  };
}
