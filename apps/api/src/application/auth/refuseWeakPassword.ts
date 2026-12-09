import { WeakPasswordError } from '../../domain/errors';
import { passwordProblemOf } from '../../domain/users/passwordPolicy';

/** Before it is ever hashed. */
export function refuseWeakPassword(password: string, email: string): void {
	const problem = passwordProblemOf(password, email);

	if (problem !== null) {
		throw new WeakPasswordError(`The new password is not acceptable: ${problem}`);
	}
}
