import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { networkOf } from './clientAddress';

describe('networkOf', () => {
	it.each([
		['198.51.100.23', '198.51.100.0/24'],
		['::ffff:198.51.100.23', '198.51.100.0/24'],
		['2001:db8:85a3:8d3:1319:8a2e:370:7348', '2001:db8:85a3::/48'],
		['2001:db8::1', '2001:db8:0::/48'],
		['::1', '0:0:0::/48'],
		['not an address', 'unknown'],
	])('keeps only the network of %s', (address, network) => {
		expect(networkOf(address)).toBe(network);
	});

	it('never keeps the host part of an IPv4 address', () => {
		fc.assert(
			fc.property(fc.ipV4(), (address) => {
				const [first, second, third] = address.split('.');

				expect(networkOf(address)).toBe(`${first ?? ''}.${second ?? ''}.${third ?? ''}.0/24`);
			}),
		);
	});
});
