// Only a slow, salted hash, never the password itself.
export interface PasswordHasher {
	hash(password: string): Promise<string>;
	// In time that does not depend on where they differ.
	verify(passwordHash: string, password: string): Promise<boolean>;
}
