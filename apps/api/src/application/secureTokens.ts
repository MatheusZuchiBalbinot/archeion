import { createHash, randomBytes } from 'node:crypto';

const TOKEN_BYTES = 32;

/**
 * A bearer secret (a session id, a share link token): 256 random bits in base64url, handed out
 * once and never stored as is.
 */
export function generateToken(): string {
	return randomBytes(TOKEN_BYTES).toString('base64url');
}

/**
 * What the database keeps instead of the token. With 256 random bits a plain SHA-256 is enough;
 * a slow password hash would only cost time on every request.
 */
export function hashToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}
