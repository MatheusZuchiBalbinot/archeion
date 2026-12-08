import { emailSchema, MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@archeion/shared';

export type EmailProblem = 'missing' | 'invalid';

export type NewPasswordProblem = 'tooShort' | 'tooLong';

/**
 * What keeps an address from being sent, or null: the API checks the same schema.
 */
export function emailProblemOf(email: string): EmailProblem | null {
	if (email.trim() === '') {
		return 'missing';
	}

	return emailSchema.safeParse(email.trim()).success ? null : 'invalid';
}

/**
 * The length of a new password, checked before it goes; whether it is too easy to guess, only the
 * API says, against its list.
 */
export function newPasswordProblemOf(password: string): NewPasswordProblem | null {
	if (password.length < MIN_PASSWORD_LENGTH) {
		return 'tooShort';
	}

	return password.length > MAX_PASSWORD_LENGTH ? 'tooLong' : null;
}
