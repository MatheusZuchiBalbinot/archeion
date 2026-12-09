import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DATABASE_DIR = import.meta.dirname;
const DOMAIN_ERRORS_IMPORT = /from '\.\.\/\.\.\/domain\/errors'/;
// The pool: a connection that never came free is the server being busy, not a rule of the drive.
const POOL_FILE = 'database.ts';

function adaptersThrowingDomainErrors(): ReadonlyArray<string> {
	return readdirSync(DATABASE_DIR).filter(
		(name) =>
			name.endsWith('.ts') &&
			!name.endsWith('.spec.ts') &&
			DOMAIN_ERRORS_IMPORT.test(readFileSync(join(DATABASE_DIR, name), 'utf8')),
	);
}

describe('the database adapters', () => {
	// The use case finds, checks and refuses; the adapter answers with a union it translates.
	it('throw no domain error', () => {
		const throwing = adaptersThrowingDomainErrors().filter((name) => name !== POOL_FILE);

		expect(throwing).toEqual([]);
	});
});
