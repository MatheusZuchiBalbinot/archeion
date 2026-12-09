import type { TFunction } from 'i18next';

import { MAX_PASSWORD_LENGTH, MIN_PASSWORD_LENGTH } from '@archeion/shared';

import type { EmailProblem, NewPasswordProblem } from '../domain/credentialChecks/credentialChecks';

export function emailErrorText(problem: EmailProblem | null, t: TFunction): string | null {
	if (problem === null) {
		return null;
	}

	return t(`auth.emailProblems.${problem}`);
}

export function newPasswordErrorText(problem: NewPasswordProblem | null, t: TFunction): string | null {
	if (problem === null) {
		return null;
	}

	return t(`auth.passwordProblems.${problem}`, { min: MIN_PASSWORD_LENGTH, max: MAX_PASSWORD_LENGTH });
}

export function newPasswordHint(t: TFunction): string {
	return t('auth.passwordHint', { min: MIN_PASSWORD_LENGTH });
}
