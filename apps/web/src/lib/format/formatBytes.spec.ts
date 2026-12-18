import { describe, expect, it } from 'vitest';

import { formatBytes } from './formatBytes';

describe('formatBytes', () => {
	it.each([
		[22, 'pt-BR', '22 bytes'],
		[22, 'en', '22 bytes'],
		[1, 'en', '1 byte'],
		[1536, 'pt-BR', '1,5 kB'],
		[91_540_000, 'pt-BR', '91,5 MB'],
		[1_000_000_000, 'en', '1 GB'],
		[1536, 'en', '1.5 kB'],
	])('shows %i bytes in %s as %s', (bytes, locale, expected) => {
		expect(formatBytes(bytes, locale)).toBe(expected);
	});
});
