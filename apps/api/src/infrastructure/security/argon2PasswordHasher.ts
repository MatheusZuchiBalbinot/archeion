import { hash, verify } from '@node-rs/argon2';

import type { PasswordHasher } from '../../application/shared/passwordHasher';

export type Argon2Cost = {
	// KiB of memory each hash takes.
	readonly memoryCost: number;
	readonly timeCost: number;
};

// OWASP's recommendation for Argon2id, and the library's defaults: 19 MiB, 2 passes, one lane.
export const RECOMMENDED_ARGON2_COST: Argon2Cost = { memoryCost: 19_456, timeCost: 2 };

/**
 * Argon2id at the given cost. The hash carries its parameters (PHC format), so a hash made at one
 * cost is still checked after the cost changes, and raising it later keeps old hashes readable.
 */
export function createArgon2PasswordHasher(cost: Argon2Cost = RECOMMENDED_ARGON2_COST): PasswordHasher {
	return {
		hash: (password) => hash(password, cost),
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
