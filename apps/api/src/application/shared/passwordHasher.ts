// How a password (an account's, a link's) is kept: only a slow, salted hash, never the password itself.
export interface PasswordHasher {
	hash(password: string): Promise<string>;
	// Whether the password matches the hash, in time that does not depend on where they differ.
	verify(passwordHash: string, password: string): Promise<boolean>;
}
