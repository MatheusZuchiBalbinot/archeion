import { allowedFileTypeOf, DOWNLOAD_ONLY_CONTENT, type ExpectedContent } from '@archeion/shared';

import { FILE_TYPE_POLICY } from '../../constants/archeion';

export type FileTypePolicy = (typeof FILE_TYPE_POLICY)[keyof typeof FILE_TYPE_POLICY];

/**
 * What the content of a file with this name must be under the policy, or null when the name is
 * refused. A name the registry knows is always checked against its type, whatever the policy: a
 * `.pdf` must still be a PDF.
 */
export function expectedContentOf(name: string, policy: FileTypePolicy): ExpectedContent | null {
	const known = allowedFileTypeOf(name);

	if (known !== null || policy === FILE_TYPE_POLICY.knownOnly) {
		return known;
	}

	return DOWNLOAD_ONLY_CONTENT;
}
