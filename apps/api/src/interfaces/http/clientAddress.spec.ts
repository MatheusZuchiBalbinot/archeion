import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { limitedAddressOf, networkOf } from './clientAddress';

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

describe('limitedAddressOf', () => {
	it.each([
		['198.51.100.23', '198.51.100.23'],
		['::ffff:198.51.100.23', '198.51.100.23'],
		['2001:db8:85a3:8d3:1319:8a2e:370:7348', '2001:db8:85a3:8d3::/64'],
	])('counts %s as %s', (address, counted) => {
		expect(limitedAddressOf(address)).toBe(counted);
	});

	// Otherwise one line would get 2^64 fresh tries at a link's password.
	it('counts every address of one /64 as the same client', () => {
		const groups = fc.array(fc.integer({ min: 0, max: 0xffff }), { minLength: 4, maxLength: 4 });

		fc.assert(
			fc.property(groups, groups, groups, (network, firstHost, secondHost) => {
				const first = ipv6Of([...network, ...firstHost]);
				const second = ipv6Of([...network, ...secondHost]);

				expect(limitedAddressOf(first)).toBe(limitedAddressOf(second));
			}),
		);
	});
});

function ipv6Of(groups: ReadonlyArray<number>): string {
	return groups.map((group) => group.toString(16)).join(':');
}
