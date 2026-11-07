import { createHash, timingSafeEqual } from 'node:crypto';
import { isIPv4, isIPv6 } from 'node:net';
import type { FastifyRequest } from 'fastify';

// The address limiters count a request by.
export type ClientAddressOf = (request: FastifyRequest) => string;

// CloudFront adds both to what it forwards: the secret, from the origin's settings, proves the
// request came through it, and only then is the viewer's address its word.
const ORIGIN_SECRET_HEADER = 'x-origin-verify';
const VIEWER_ADDRESS_HEADER = 'cloudfront-viewer-address';
const IPV4_KEPT_OCTETS = 3;
const IPV6_KEPT_GROUPS = 3;
// A /64 is the subnet one customer line gets: every address in it is the same client to a limiter.
const IPV6_LIMITED_GROUPS = 4;
const IPV6_GROUPS = 8;
const IPV4_MAPPED_PREFIX = '::ffff:';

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

/**
 * What a limiter counts an address by: an IPv4 address as it is, an IPv6 one by its /64, since a single
 * line hands out more addresses in it than any limit could count one by one.
 */
export function limitedAddressOf(address: string): string {
	const plain = withoutIpv4MappedPrefix(address);

	if (!isIPv6(plain)) {
		return plain;
	}

	return `${expandedGroups(plain).slice(0, IPV6_LIMITED_GROUPS).join(':')}::/64`;
}

/**
 * The network an address belongs to, as much as a trail may keep of it: the /24 of an IPv4 address,
 * the /48 of an IPv6 one. Enough to see a run of failures from one place, not to point at a person.
 */
export function networkOf(address: string): string {
	const plain = withoutIpv4MappedPrefix(address);

	if (isIPv4(plain)) {
		return `${plain.split('.').slice(0, IPV4_KEPT_OCTETS).join('.')}.0/24`;
	}

	if (isIPv6(plain)) {
		return `${expandedGroups(plain).slice(0, IPV6_KEPT_GROUPS).join(':')}::/48`;
	}

	return 'unknown';
}

function withoutIpv4MappedPrefix(address: string): string {
	return address.toLowerCase().startsWith(IPV4_MAPPED_PREFIX) ? address.slice(IPV4_MAPPED_PREFIX.length) : address;
}

// Compared as digests, which have the same length whatever was sent.
function digestOf(value: string): Buffer {
	return createHash('sha256').update(value).digest();
}

function withoutPort(address: string): string {
	const portStart = address.lastIndexOf(':');

	return portStart === -1 ? address : address.slice(0, portStart);
}

// The eight groups of an IPv6 address, the `::` filled in.
function expandedGroups(address: string): ReadonlyArray<string> {
	const [head = '', tail] = address.split('::');
	const headGroups = head === '' ? [] : head.split(':');
	const tailGroups = tail === undefined || tail === '' ? [] : tail.split(':');
	const missing = IPV6_GROUPS - headGroups.length - tailGroups.length;

	return [...headGroups, ...Array.from({ length: Math.max(missing, 0) }, () => '0'), ...tailGroups];
}
