import { createHmac, timingSafeEqual } from 'node:crypto';

interface OperatorTokenPayload {
  sub: string;
  exp: number;
}

const TOKEN_LIFETIME_SECONDS = 8 * 60 * 60;

export function createOperatorToken(operatorId: string, secret: string): string {
  if (!secret) throw new Error('JWT_SECRET non configurato');

  const payload = Buffer.from(JSON.stringify({
    sub: operatorId,
    exp: Math.floor(Date.now() / 1000) + TOKEN_LIFETIME_SECONDS,
  } satisfies OperatorTokenPayload)).toString('base64url');
  const signature = createHmac('sha256', secret).update(payload).digest('base64url');
  return `${payload}.${signature}`;
}

export function verifyOperatorToken(token: string, secret: string): OperatorTokenPayload | null {
  if (!secret) return null;

  const [payload, signature, extra] = token.split('.');
  if (!payload || !signature || extra !== undefined) return null;

  const expected = createHmac('sha256', secret).update(payload).digest();
  const received = Buffer.from(signature, 'base64url');
  if (received.length !== expected.length || !timingSafeEqual(received, expected)) return null;

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString()) as OperatorTokenPayload;
    if (typeof decoded.sub !== 'string' || decoded.exp <= Math.floor(Date.now() / 1000)) return null;
    return decoded;
  } catch {
    return null;
  }
}