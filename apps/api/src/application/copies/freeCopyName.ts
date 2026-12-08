import { firstFreeName, type FreeNameSearch } from '../../domain/nodes/firstFreeName';
import type { CopyNodes, NamePlace } from './copyPorts';

// The original's name and kind: a file keeps its extension after the suffix.
export type OriginalName = Omit<FreeNameSearch, 'isTaken'>;

/**
 * The first "name (2)", "name (3)" and so on free beside the original. Under the owner's lock, so
 * nothing takes it before the copy is written.
 */
export function freeCopyName(copyNodes: Pick<CopyNodes, 'isNameTaken'>, place: NamePlace, original: OriginalName): Promise<string> {
	return firstFreeName({ ...original, isTaken: (candidate) => copyNodes.isNameTaken(place, candidate) });
}
