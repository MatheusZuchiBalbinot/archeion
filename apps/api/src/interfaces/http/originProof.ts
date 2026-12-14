import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';

// CloudFront adds it to every request it forwards to the API; the API's settings hold the same secret.
const ORIGIN_SECRET_HEADER = 'x-origin-verify';

export type OriginProof = (request: FastifyRequest) => boolean;

/** Whether a request carries the secret our CloudFront distribution adds, and so came through it. */
export function buildOriginProof(originSecret: string): OriginProof {
	const secretDigest = digestOf(originSecret);

	return function isThroughCloudFront(request: FastifyRequest): boolean {
		const sentSecret = request.headers[ORIGIN_SECRET_HEADER];

		return typeof sentSecret === 'string' && timingSafeEqual(digestOf(sentSecret), secretDigest);
	};
}

// Compared as digests, which have the same length whatever was sent.
function digestOf(value: string): Buffer {
	return createHash('sha256').update(value).digest();
}
