import { describe, expect, it } from 'vitest';

import { readLinkToken } from './linkToken';

describe('readLinkToken', () => {
	it.each([
		['#token=Ab-_09', 'Ab-_09'],
		['token=Ab-_09', 'Ab-_09'],
		['#other=1&token=abc', 'abc'],
		['', null],
		['#', null],
		['#token=', null],
		['#tok=abc', null],
	])('reads %j as %j', (hash, token) => {
		expect(readLinkToken(hash)).toBe(token);
	});
});
