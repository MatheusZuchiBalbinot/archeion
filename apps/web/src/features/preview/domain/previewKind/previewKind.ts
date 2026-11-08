import { fileTypeOf, type PreviewKind } from '@archeion/shared';

import { FILE_PREVIEW } from '@/constants/archeion';

/**
 * How the preview shows a file, by its extension: the upload already checked that the content
 * matches it. What has no reader here (slides, archives) gets 'none': its details and a download.
 */
export function previewKindOf(fileName: string): PreviewKind | 'none' {
	return fileTypeOf(fileName)?.preview ?? 'none';
}

// Where a slideshow goes from `index`: the next image of the list, past whatever else lies between;
// null when no image comes after.
export function nextImageIndexOf(fileNames: ReadonlyArray<string>, index: number): number | null {
	const next = fileNames.findIndex((name, position) => position > index && previewKindOf(name) === FILE_PREVIEW.image);

	return next === -1 ? null : next;
}
