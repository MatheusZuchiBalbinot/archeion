import { NameConflictError } from '../errors';
import { suffixedName } from './suffixedName';

export type FreeNameSearch = {
	readonly name: string;
	readonly kind: 'folder' | 'file';
	// Whether the folder already has an item with this name.
	readonly isTaken: (candidate: string) => Promise<boolean>;
};

// "name (2)" is the first copy.
const FIRST_SUFFIX = 2;
// Past this many copies, the search gives up rather than look further.
const MAX_SUFFIX_ATTEMPTS = 1000;

/**
 * The first of "name (2)", "name (3)" and so on that the folder does not have yet. Throws
 * NameConflictError when every one tried is taken.
 */
export async function firstFreeName(search: FreeNameSearch): Promise<string> {
	for (let attempt = FIRST_SUFFIX; attempt < FIRST_SUFFIX + MAX_SUFFIX_ATTEMPTS; attempt += 1) {
		const candidate = suffixedName(search.name, search.kind, attempt);

		if (!(await search.isTaken(candidate))) {
			return candidate;
		}
	}

	throw new NameConflictError(`No free name for ${search.name} after ${String(MAX_SUFFIX_ATTEMPTS)} attempts`);
}
