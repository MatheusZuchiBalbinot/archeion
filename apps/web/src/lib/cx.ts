/**
 * The class names that apply, joined: a name that is false, null or undefined is left out.
 */
export function cx(...names: ReadonlyArray<string | false | null | undefined>): string {
	return names.filter((name) => typeof name === 'string' && name !== '').join(' ');
}
