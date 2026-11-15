import type { FastifyInstance } from 'fastify';

// The API answers JSON and redirects, never a page: nothing in a response may run, be framed or
// be read as another type, and nothing is kept by a cache: an answer is one person's, or a link's
// that may be revoked the next moment. The web's own policy (CSP for the app, HSTS) belongs where it
// is served.
const SECURITY_HEADERS: Readonly<Record<string, string>> = {
	'cache-control': 'no-store',
	'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'cross-origin-resource-policy': 'same-origin',
};

/**
 * Adds the headers to every response, errors included.
 */
export function registerSecurityHeaders(app: FastifyInstance): void {
	app.addHook('onSend', async (_request, reply, payload) => {
		reply.headers(SECURITY_HEADERS);

		return payload;
	});
}
