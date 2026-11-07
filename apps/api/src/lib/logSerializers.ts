import { stdSerializers, type SerializedError } from 'pino';

// What a database error keeps in the log: where it failed, never the values it was given.
type RedactedDatabaseError = {
	readonly type: string;
	// Fixed, never the error's own: that one quotes the values.
	readonly message: string;
	readonly query: string | null;
	readonly driver: DriverFields | null;
	readonly stack: string;
};

// The driver's fields that name the failure without quoting a value; `detail`, `where` and the message
// can carry a name, an email or a note's text, so they stay out.
type DriverFields = {
	readonly code: string;
	readonly constraint: string | null;
	readonly table: string | null;
	readonly routine: string | null;
};

const STACK_FRAME_PREFIX = 'at ';
const REDACTED_MESSAGE = 'A database statement failed';

// For every logger of the API and the worker: errors go through `serializeError` under the `err` key.
export const LOG_SERIALIZERS = { err: serializeError };

/**
 * Pino's own error serializer, except for database errors. The query builder's error spells out the
 * statement's parameters in its message and keeps them as a field; the driver's carries a `detail`
 * that quotes the row. Both would put people's names and text in the logs.
 */
export function serializeError(error: Error): SerializedError | RedactedDatabaseError {
	const isQueryBuilderError = hasField(error, 'query') && hasField(error, 'params');

	if (isQueryBuilderError) {
		const query = stringOrNull(error.query);

		return { type: error.name, message: REDACTED_MESSAGE, query, driver: driverFieldsOf(error.cause), stack: stackFramesOf(error) };
	}

	const driver = driverFieldsOf(error);

	if (driver !== null) {
		return { type: error.name, message: REDACTED_MESSAGE, query: null, driver, stack: stackFramesOf(error) };
	}

	return stdSerializers.err(error);
}

// The driver's errors are told apart by a Postgres SQLSTATE and a severity, both always present.
function driverFieldsOf(value: unknown): DriverFields | null {
	const isDriverError = hasField(value, 'code') && hasField(value, 'severity');
	const code = isDriverError ? stringOrNull(value.code) : null;

	if (code === null) {
		return null;
	}

	return { code, constraint: fieldOrNull(value, 'constraint'), table: fieldOrNull(value, 'table'), routine: fieldOrNull(value, 'routine') };
}

// Only the frames: the stack's first line repeats the message, values and all.
function stackFramesOf(error: Error): string {
	const lines = error.stack?.split('\n') ?? [];

	return lines
		.map((line) => line.trim())
		.filter((line) => line.startsWith(STACK_FRAME_PREFIX))
		.join('\n');
}

function hasField<K extends string>(value: unknown, key: K): value is Record<K, unknown> {
	return typeof value === 'object' && value !== null && key in value;
}

function fieldOrNull(value: unknown, key: string): string | null {
	return hasField(value, key) ? stringOrNull(value[key]) : null;
}

function stringOrNull(value: unknown): string | null {
	return typeof value === 'string' ? value : null;
}
