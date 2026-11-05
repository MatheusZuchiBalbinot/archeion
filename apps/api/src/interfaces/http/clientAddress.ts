import { createHash, timingSafeEqual } from 'node:crypto';
import type { FastifyRequest } from 'fastify';

// The address limiters count a request by.
export type ClientAddressOf = (request: FastifyRequest) => string;

// CloudFront adds both to what it forwards: the secret, from the origin's settings, proves the
// request came through it, and only then is the viewer's address its word.
const ORIGIN_SECRET_HEADER = 'x-origin-secret';
const VIEWER_ADDRESS_HEADER = 'cloudfront-viewer-address';

/**
 * Without a secret the API is reached directly and the connection's address is the client's. With
 * one, a request that proves it came through CloudFront is counted by the viewer's address
 * (`ip:port`, the IPv6 form included), and any other by the connection's.
 */
export function buildClientAddressOf(originSecret: string | null): ClientAddressOf {
	if (originSecret === null) {
		return (request) => request.ip;
	}

	const secretDigest = digestOf(originSecret);

	return function clientAddressOf(request: FastifyRequest): string {
		const sentSecret = request.headers[ORIGIN_SECRET_HEADER];
		const viewerAddress = request.headers[VIEWER_ADDRESS_HEADER];
		const isThroughCloudFront = typeof sentSecret === 'string' && timingSafeEqual(digestOf(sentSecret), secretDigest);
		const hasViewerAddress = isThroughCloudFront && typeof viewerAddress === 'string';

		if (!hasViewerAddress) {
			return request.ip;
		}

		return withoutPort(viewerAddress);
	};
}

// Compared as digests, which have the same length whatever was sent.
function digestOf(value: string): Buffer {
	return createHash('sha256').update(value).digest();
}

function withoutPort(address: string): string {
	const portStart = address.lastIndexOf(':');

	return portStart === -1 ? address : address.slice(0, portStart);
}
