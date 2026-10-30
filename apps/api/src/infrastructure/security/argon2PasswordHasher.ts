import { hash, verify } from '@node-rs/argon2';

import type { PasswordHasher } from '../../application/shares/passwordHasher';

/**
 * Argon2id with the library's defaults (19 MiB, 2 passes, one lane: OWASP's recommendation). The
 * hash carries its parameters (PHC format), so raising the cost later keeps old hashes readable.
 */
export function createArgon2PasswordHasher(): PasswordHasher {
	return {
		hash: (password) => hash(password),
		verify: async (passwordHash, password) => {
			try {
				return await verify(passwordHash, password);
			} catch {
				// A hash that does not parse matches nothing; it is not worth failing the request for.
				return false;
			}
		},
	};
}
