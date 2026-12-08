import type { TFunction } from 'i18next';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@archeion/shared';

import type { EmailProblem, NewPasswordProblem } from '../domain/credentialChecks';

/**
 * The words beside an address field for what is wrong with it, or null.
 */
export function emailErrorText(problem: EmailProblem | null, t: TFunction): string | null {
	if (problem === null) {
		return null;
	}

	return t(`auth.emailProblems.${problem}`);
}

/**
 * The words beside a new password for what is wrong with its length, or null.
 */
export function newPasswordErrorText(problem: NewPasswordProblem | null, t: TFunction): string | null {
	if (problem === null) {
		return null;
	}

	return t(`auth.passwordProblems.${problem}`, { min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH });
}

/**
 * What every new password field says before anything goes wrong.
 */
export function newPasswordHint(t: TFunction): string {
	return t('auth.passwordHint', { min: MIN_PASSWORD_LENGTH });
}
