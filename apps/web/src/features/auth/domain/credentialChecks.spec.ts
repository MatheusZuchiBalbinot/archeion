import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { emailSchema, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@archeion/shared';

import { emailProblemOf, newPasswordProblemOf } from './credentialChecks';

describe('emailProblemOf', () => {
	it.each([
		['', 'missing'],
		['   ', 'missing'],
		['ana', 'invalid'],
		['ana@', 'invalid'],
		['ana@example.com', null],
		[' ana@example.com ', null],
	] as const)('judges %j as %s', (email, problem) => {
		expect(emailProblemOf(email)).toBe(problem);
	});

	it('lets through exactly what the API takes, once trimmed', () => {
		fc.assert(
			fc.property(fc.oneof(fc.emailAddress(), fc.string()), (typed) => {
				const isTakenByApi = emailSchema.safeParse(typed.trim()).success;

				expect(emailProblemOf(typed) === null).toBe(isTakenByApi);
			}),
		);
	});
});

describe('newPasswordProblemOf', () => {
	it('asks for the length the API asks for, and nothing about the characters', () => {
		fc.assert(
			fc.property(fc.string({ maxLength: MAX_PASSWORD_LENGTH + 20 }), (password) => {
				expect(newPasswordProblemOf(password)).toBe(expectedProblemOf(password.length));
			}),
		);
	});
});

function expectedProblemOf(length: number): string | null {
	if (length < MIN_PASSWORD_LENGTH) {
		return 'tooShort';
	}

	return length > MAX_PASSWORD_LENGTH ? 'tooLong' : null;
}
