// An object whose keys are its own values: `NODE_KIND.folder` is `'folder'`. A comparison names the
// value from one place, and TypeScript still narrows the union by it.
export type Literals<T extends string> = { readonly [K in T]: K };

/**
 * The `Literals` object of a list of values, such as the options of a `z.enum`.
 */
export function literalsOf<const T extends string>(values: ReadonlyArray<T>): Literals<T> {
	return Object.fromEntries(values.map((value) => [value, value])) as Literals<T>;
}
