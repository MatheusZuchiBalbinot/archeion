const UNIQUE_VIOLATION = '23505';

/**
 * Whether `error` is Postgres refusing a write because of the named unique constraint.
 * Drizzle wraps the driver's error, so the check looks at the error and at its cause.
 */
export function isUniqueViolation(error: unknown, constraintName: string): boolean {
	if (hasPostgresCode(error, constraintName)) {
		return true;
	}

	return error instanceof Error && hasPostgresCode(error.cause, constraintName);
}

function hasPostgresCode(error: unknown, constraintName: string): boolean {
	if (typeof error !== 'object' || error === null) {
		return false;
	}

	return 'code' in error && error.code === UNIQUE_VIOLATION && 'constraint' in error && error.constraint === constraintName;
}
