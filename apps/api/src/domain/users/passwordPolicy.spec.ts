import fc from 'fast-check';
import { describe, expect, it } from 'vitest';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@archeion/shared';

import { passwordProblemOf } from './passwordPolicy';

const EMAIL = 'ana.souza@example.com';

describe('passwordProblemOf', () => {
	it.each([
		['correct horse battery staple', null],
		['Tr0ub4dor&3xyz', null],
		['uma frase longa em português', null],
		['short', 'too_short'],
		['elevenchars', 'too_short'],
		['x'.repeat(MAX_PASSWORD_LENGTH + 1), 'too_long'],
		['password1234', 'common'],
		['PASSWORD1234', 'common'],
		['Qwertyuiop123', 'common'],
		['senha1234567', 'common'],
		['aaaaaaaaaaaaaaaa', 'repeated'],
		['111111111111', 'repeated'],
		['ana.souza@example.com!', 'contains_email'],
		['my name is ANA.SOUZA, hi', 'contains_email'],
	] as const)('judges %s as %s', (password, problem) => {
		expect(passwordProblemOf(password, EMAIL)).toBe(problem);
	});

	it('takes the shortest and the longest lengths the rule allows', () => {
		expect(passwordProblemOf('a1b2c3d4e5f6x'.slice(0, MIN_PASSWORD_LENGTH), EMAIL)).toBeNull();
		expect(passwordProblemOf('ab'.repeat(MAX_PASSWORD_LENGTH / 2), EMAIL)).toBeNull();
	});

	// A short local part ("ana@…") is too often a piece of an ordinary word to refuse.
	it('lets a password hold a local part shorter than four characters', () => {
		expect(passwordProblemOf('banana bread for breakfast', 'ana@example.com')).toBeNull();
	});

	it('refuses anything shorter than the minimum, whatever it holds', () => {
		fc.assert(
			fc.property(fc.string({ maxLength: MIN_PASSWORD_LENGTH - 1 }), (password) => {
				expect(passwordProblemOf(password, EMAIL)).toBe('too_short');
			}),
		);
	});

	it('refuses anything longer than the maximum, whatever it holds', () => {
		fc.assert(
			fc.property(fc.string({ minLength: MAX_PASSWORD_LENGTH + 1, maxLength: MAX_PASSWORD_LENGTH * 2 }), (password) => {
				expect(passwordProblemOf(password, EMAIL)).toBe('too_long');
			}),
		);
	});

	it('refuses the account’s address inside a password of any length the rule allows, in any case', () => {
		const around = fc.string({ maxLength: 40 });

		fc.assert(
			fc.property(around, around, fc.boolean(), (before, after, isUpper) => {
				const email = isUpper ? EMAIL.toUpperCase() : EMAIL;
				const password = `${before}${email}${after}`;

				fc.pre(password.length <= MAX_PASSWORD_LENGTH);
				expect(passwordProblemOf(password, EMAIL)).toBe('contains_email');
			}),
		);
	});

	it('judges a password the same in any case of its letters', () => {
		fc.assert(
			fc.property(fc.string({ minLength: MIN_PASSWORD_LENGTH, maxLength: 40 }), (password) => {
				expect(passwordProblemOf(password.toUpperCase(), EMAIL)).toBe(passwordProblemOf(password.toLowerCase(), EMAIL));
			}),
		);
	});
});
