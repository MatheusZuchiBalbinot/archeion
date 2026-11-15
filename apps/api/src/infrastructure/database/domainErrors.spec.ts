import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const DATABASE_DIR = import.meta.dirname;
const DOMAIN_ERRORS_IMPORT = /from '\.\.\/\.\.\/domain\/errors'/;
// Adapters that still throw a domain error from before the rule. The list only shrinks: a feature in
// one of these areas moves the decision up to its use case and takes the file off.
const BASELINE = new Set([
	'accountUsage.ts',
	'drizzleCollectionRepository.ts',
	'drizzleCopyRepository.ts',
	'drizzleRuleRepository.ts',
	'drizzleUploadRepository.ts',
	'nodeRows.ts',
]);
// The pool: a connection that never came free is the server being busy, not a rule of the drive.
const POOL_FILE = 'database.ts';

function adaptersThrowingDomainErrors(): ReadonlyArray<string> {
	return readdirSync(DATABASE_DIR).filter(
		(name) => name.endsWith('.ts') && !name.endsWith('.spec.ts') && DOMAIN_ERRORS_IMPORT.test(readFileSync(join(DATABASE_DIR, name), 'utf8')),
	);
}

describe('the database adapters', () => {
	// The use case finds, checks and refuses; the adapter answers with a union it translates.
	it('throw no domain error, but for the ones from before the rule', () => {
		const newOnes = adaptersThrowingDomainErrors().filter((name) => !BASELINE.has(name) && name !== POOL_FILE);

		expect(newOnes).toEqual([]);
	});

	it('keep the baseline to the files that still need it', () => {
		const stillThrowing = new Set(adaptersThrowingDomainErrors());
		const cleared = [...BASELINE].filter((name) => !stillThrowing.has(name));

		expect(cleared).toEqual([]);
	});
});
