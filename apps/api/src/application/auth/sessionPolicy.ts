import { createHash, randomBytes } from 'node:crypto';

const SECONDS_PER_HOUR = 3600;
const SESSION_TOKEN_BYTES = 32;

// PLAN.md, seção 2: a session lasts 7 days at most, and ends after 24 hours without use.
export const SESSION_MAX_AGE_SECONDS = 7 * 24 * SECONDS_PER_HOUR;
export const SESSION_IDLE_TIMEOUT_SECONDS = 24 * SECONDS_PER_HOUR;
// Recording every request would write a row per request; once in a while is enough for the idle timeout.
export const SESSION_TOUCH_INTERVAL_SECONDS = 5 * 60;

/**
 * A new session token: random, sent to the browser once, never stored as is.
 */
export function generateSessionToken(): string {
	return randomBytes(SESSION_TOKEN_BYTES).toString('base64url');
}

/**
 * What the database keeps instead of the token. The token carries 256 random bits, so a plain
 * SHA-256 is enough; a slow password hash would only cost time on every request.
 */
export function hashSessionToken(token: string): string {
	return createHash('sha256').update(token).digest('hex');
}
