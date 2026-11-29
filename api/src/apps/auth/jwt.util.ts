import * as crypto from 'node:crypto';

/**
 * Minimal HS256 JWT implementation — no external dependencies.
 * Tokens are: base64url(header).base64url(payload).base64url(signature)
 * where signature = HMAC-SHA256(secret, header + '.' + payload).
 */

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(input: string): Buffer {
  const padded = input.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (input.length % 4)) % 4);
  return Buffer.from(padded, 'base64');
}

export interface JwtPayload {
  sub: string; // user uuid
  email: string;
  iat: number;
  exp: number;
  apiKeyWorkspaceId?: number;
  apiKeyUuid?: string;
  [key: string]: unknown;
}

export function signJwt(
  payload: Omit<JwtPayload, 'iat' | 'exp'>,
  secret: string,
  expiresInSeconds = 60 * 60 * 24 * 7, // 7 days
): string {
  const now = Math.floor(Date.now() / 1000);
  const full = { ...payload, iat: now, exp: now + expiresInSeconds } as JwtPayload;

  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const body = base64UrlEncode(JSON.stringify(full));
  const signature = crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest();
  return `${header}.${body}.${base64UrlEncode(signature)}`;
}

export function verifyJwt(token: string, secret: string): JwtPayload {
  const parts = token.split('.');
  if (parts.length !== 3) throw new Error('Malformed JWT');
  const [header, body, signature] = parts;

  // Pin algorithm — reject `alg=none`, RS256, etc.
  let parsedHeader: { alg?: string; typ?: string };
  try {
    parsedHeader = JSON.parse(base64UrlDecode(header).toString('utf8'));
  } catch {
    throw new Error('Malformed JWT header');
  }
  if (parsedHeader.alg !== 'HS256') throw new Error('Unsupported JWT algorithm');
  if (parsedHeader.typ && parsedHeader.typ !== 'JWT') throw new Error('Unsupported JWT type');

  const expected = base64UrlEncode(
    crypto.createHmac('sha256', secret).update(`${header}.${body}`).digest(),
  );
  // Constant-time compare
  const sigBuf = Buffer.from(signature);
  const expBuf = Buffer.from(expected);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    throw new Error('Invalid signature');
  }

  let payload: JwtPayload;
  try {
    payload = JSON.parse(base64UrlDecode(body).toString('utf8')) as JwtPayload;
  } catch {
    throw new Error('Malformed JWT body');
  }

  // Defence-in-depth payload shape check.
  if (typeof payload.sub !== 'string' || payload.sub.length === 0) {
    throw new Error('Invalid JWT subject');
  }
  if (typeof payload.email !== 'string' || payload.email.length === 0) {
    throw new Error('Invalid JWT email');
  }

  const nowSec = Math.floor(Date.now() / 1000);
  const skew = 60;
  if (typeof payload.iat === 'number' && payload.iat - skew > nowSec) {
    throw new Error('Token issued in the future');
  }
  const nbf = (payload as unknown as { nbf?: number }).nbf;
  if (typeof nbf === 'number' && nbf - skew > nowSec) {
    throw new Error('Token not yet valid');
  }
  if (typeof payload.exp !== 'number' || payload.exp < nowSec) {
    throw new Error('Token expired');
  }
  return payload;
}
