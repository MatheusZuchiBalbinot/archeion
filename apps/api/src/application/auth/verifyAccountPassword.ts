import type { UserId } from '@archeion/shared';

import { InvalidCredentialsError } from '../../domain/errors';
import type { PasswordHasher } from '../shared/passwordHasher';
import type { AccountCredentials, AccountRepository } from './authPorts';

export type PasswordCheck = {
	readonly accounts: Pick<AccountRepository, 'findById'>;
	readonly passwords: PasswordHasher;
};

/** Throws InvalidCredentialsError otherwise, the shared demonstration included, which has no password. */
export async function verifyAccountPassword(
	check: PasswordCheck,
	userId: UserId,
	password: string,
): Promise<AccountCredentials> {
	const account = await check.accounts.findById(userId);
	const passwordHash = account?.passwordHash ?? null;
	const isRight = passwordHash !== null && (await check.passwords.verify(passwordHash, password));

	if (account === null || !isRight) {
		throw new InvalidCredentialsError('The password typed is not the account’s');
	}

	return account;
}
