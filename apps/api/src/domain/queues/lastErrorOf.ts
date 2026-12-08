// What a failure leaves in a queue's row: enough to tell what went wrong, never a whole stack.
const MAX_ERROR_LENGTH = 500;

/**
 * The failure of a try, as a queue keeps it for whoever looks into a row that keeps failing.
 */
export function lastErrorOf(error: unknown): string {
	const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);

	return message.slice(0, MAX_ERROR_LENGTH);
}
