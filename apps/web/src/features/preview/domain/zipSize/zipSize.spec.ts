import { strToU8, zipSync } from 'fflate';
import { describe, expect, it } from 'vitest';

import { expandedSizeOf } from './zipSize';

describe('expandedSizeOf', () => {
	it('adds up what the entries take once unpacked, compressed or not', () => {
		const zip = zipSync({ 'a.txt': strToU8('a'.repeat(5000)), 'b/c.xml': strToU8('<x/>') }, { level: 9 });

		expect(zip.length).toBeLessThan(5000);
		expect(expandedSizeOf(zip)).toBe(5004);
	});

	it('answers null for what is not a zip', () => {
		expect(expandedSizeOf(strToU8('%PDF-1.7'))).toBeNull();
	});
});
