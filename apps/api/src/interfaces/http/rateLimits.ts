import rateLimit from '@fastify/rate-limit';
import type { FastifyInstance, FastifyRequest } from 'fastify';

// Every limiter of the API, by name. A route opts in with `config: { rateLimit: RATE_LIMITS.x }`.
// The counters live in memory: there is a single API instance, and the store keeps
// a bounded number of keys.
export const RATE_LIMITS = {
	// Generous for a person dropping a folder of files, tight for a script.
	startUpload: { max: 60, timeWindow: '1 minute' },
	// Each download link costs transfer out of the account.
	download: { max: 120, timeWindow: '1 minute' },
	createShareLink: { max: 30, timeWindow: '1 minute' },
	createUploadLink: { max: 30, timeWindow: '1 minute' },
	// Sending through an upload link: public and keyed by IP, like the share links; a folder of
	// photos fits, a script filling the owner's space does not.
	publicUpload: { max: 60, timeWindow: '1 minute' },
	// Public and keyed by IP: what makes trying tokens one after another pointless.
	publicShare: { max: 30, timeWindow: '1 minute' },
	// Opening a shared file, password included: few tries a minute per IP, on top of Argon2's own
	// cost, make guessing a link's password impractical.
	shareAccess: { max: 10, timeWindow: '1 minute' },
	// Every turn is paid to the model provider: a conversation's pace, not a script's.
	assistant: { max: 12, timeWindow: '1 minute' },
	// A summary is a paid call too, of a whole file's text: a few a minute, read one by one.
	summary: { max: 6, timeWindow: '1 minute' },
	// A broken screen reports once; a loop or a script cannot fill the logs.
	clientErrors: { max: 10, timeWindow: '1 minute' },
} as const;

/**
 * Registers the limiter without applying it anywhere by default. It runs as a preHandler, after
 * the session hook, so a signed-in person is counted by id and anyone else by IP.
 */
export async function registerRateLimits(app: FastifyInstance): Promise<void> {
	await app.register(rateLimit, { global: false, hook: 'preHandler', keyGenerator: rateLimitKeyOf });
}

function rateLimitKeyOf(request: FastifyRequest): string {
	return request.currentUser === null ? `ip:${request.ip}` : `user:${request.currentUser.id}`;
}
