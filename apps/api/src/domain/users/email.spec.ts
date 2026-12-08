import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { normalizeEmail } from './email';

describe('normalizeEmail', () => {
	it.each([
		['ana@example.com', 'ana@example.com'],
		['Ana@Example.COM', 'ana@example.com'],
		['  ana@example.com\t', 'ana@example.com'],
	])('keeps %s as %s', (typed, kept) => {
		expect(normalizeEmail(typed)).toBe(kept);
	});

	it('gives every spelling of an address one form, and keeps that form as it is', () => {
		fc.assert(
			fc.property(fc.emailAddress(), fc.boolean(), (email, isUpper) => {
				const typed = ` ${isUpper ? email.toUpperCase() : email} `;
				const kept = normalizeEmail(typed);

				expect(kept).toBe(normalizeEmail(email));
				expect(normalizeEmail(kept)).toBe(kept);
			}),
		);
	});
});
