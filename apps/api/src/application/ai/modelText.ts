/**
 * A name as a JSON string: quotes and line breaks escaped, so a name read from the drive can never
 * pass for the words of the prompt or of a tool around it.
 */
export function quoted(name: string): string {
	return JSON.stringify(name);
}
