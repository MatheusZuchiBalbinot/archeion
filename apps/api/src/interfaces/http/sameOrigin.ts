import type { FastifyInstance, FastifyRequest } from 'fastify';

import { UntrustedOriginError } from './httpErrors';

const SAFE_METHODS: ReadonlySet<string> = new Set(['GET', 'HEAD', 'OPTIONS']);

/** On top of the SameSite=Strict cookie. Browsers always send `Origin` on POST, PUT, PATCH and DELETE. */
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
