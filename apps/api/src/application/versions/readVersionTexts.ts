import { NotFoundError } from '../../domain/errors';
import type { FileVersionRepository, VersionTarget, VersionTexts } from './fileVersionRepository';

export type ReadVersionTexts = (target: VersionTarget) => Promise<VersionTexts>;

// A Word or PDF version is compared by the text the indexer read, never by its bytes: the API does
// not read them, and the browser could not tell lines apart in them.
export function buildReadVersionTexts(versions: FileVersionRepository): ReadVersionTexts {
	return async function readVersionTexts(target: VersionTarget): Promise<VersionTexts> {
		const texts = await versions.findTexts(target);

		if (texts === null) {
			throw new NotFoundError('Version not found');
		}

		return texts;
	};
}
