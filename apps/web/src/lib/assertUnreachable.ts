/** A new variant that is not handled fails to compile. */
export function assertUnreachable(value: never): never {
	throw new Error(`Unhandled variant: ${JSON.stringify(value)}`);
}
