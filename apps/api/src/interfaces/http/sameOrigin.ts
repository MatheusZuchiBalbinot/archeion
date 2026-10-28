import type { FastifyInstance, FastifyRequest } from 'fastify';

import { UntrustedOriginError } from './httpErrors';

const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * CSRF protection on top of the SameSite=Strict session cookie: a request that changes state
 * must carry the app's own `Origin`. Browsers always send it on POST, PUT, PATCH and DELETE.
 */
export function requireSameOrigin(app: FastifyInstance, appOrigin: string): void {
	app.addHook('onRequest', checkOrigin);

	async function checkOrigin(request: FastifyRequest): Promise<void> {
		if (SAFE_METHODS.has(request.method)) {
			return;
		}

		if (request.headers.origin !== appOrigin) {
			throw new UntrustedOriginError('Missing or foreign Origin header');
		}
	}
}
