const UNIQUE_VIOLATION = '23505';
const LOCK_NOT_AVAILABLE = '55P03';

/** Drizzle wraps the driver's error, so the check looks at the error and at its cause. */
export function isUniqueViolation(error: unknown, constraintName: string): boolean {
	if (hasPostgresCode(error, constraintName)) {
		return true;
	}

	return error instanceof Error && hasPostgresCode(error.cause, constraintName);
}

export function isLockNotAvailable(error: unknown): boolean {
	return codeOf(error) === LOCK_NOT_AVAILABLE || (error instanceof Error && codeOf(error.cause) === LOCK_NOT_AVAILABLE);
}

function codeOf(error: unknown): unknown {
	if (typeof error !== 'object' || error === null || !('code' in error)) {
		return undefined;
	}

	return error.code;
}

function hasPostgresCode(error: unknown, constraintName: string): boolean {
	if (typeof error !== 'object' || error === null) {
		return false;
	}

	return (
		'code' in error && error.code === UNIQUE_VIOLATION && 'constraint' in error && error.constraint === constraintName
	);
}
