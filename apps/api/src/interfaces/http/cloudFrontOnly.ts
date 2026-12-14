import type { FastifyInstance, FastifyRequest } from 'fastify';

import { API_PATHS } from '@archeion/shared';

import { UntrustedOriginError } from './httpErrors';
import { buildOriginProof } from './originProof';

// What the machine itself calls on its own port, to check a release; it tells nothing but the version.
const ANSWERED_DIRECTLY: ReadonlySet<string> = new Set([`GET ${API_PATHS.health}`]);

export type CloudFrontSettings = { readonly originSecret: string | null; readonly isCloudFrontOnly: boolean };

/**
 * In production the API answers only what came through our CloudFront distribution. The machine's port is open to
 * every CloudFront edge, and so to anyone's distribution pointed at it: such a request would skip our distribution and
 * its headers.
 */
export function requireCloudFront(app: FastifyInstance, settings: CloudFrontSettings): void {
	const { originSecret, isCloudFrontOnly } = settings;

	const isOpenToDirectRequests = !isCloudFrontOnly || originSecret === null;

	if (isOpenToDirectRequests) {
		return;
	}

	const isThroughCloudFront = buildOriginProof(originSecret);

	app.addHook('onRequest', checkProof);

	async function checkProof(request: FastifyRequest): Promise<void> {
		const isAnsweredDirectly = ANSWERED_DIRECTLY.has(`${request.method} ${request.routeOptions.url ?? ''}`);
		const isAllowed = isAnsweredDirectly || isThroughCloudFront(request);

		if (isAllowed) {
			return;
		}

		throw new UntrustedOriginError('Not through the CloudFront distribution');
	}
}
