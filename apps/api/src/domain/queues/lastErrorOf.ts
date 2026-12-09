// Enough to tell what went wrong, never a whole stack.
const MAX_ERROR_LENGTH = 500;

export function lastErrorOf(error: unknown): string {
	const message = error instanceof Error ? `${error.name}: ${error.message}` : String(error);

	return message.slice(0, MAX_ERROR_LENGTH);
}
