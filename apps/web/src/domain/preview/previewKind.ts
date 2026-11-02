import { fileTypeOf, type PreviewKind } from '@archeion/shared';

/**
 * How the preview shows a file, by its extension: the upload already checked that the content
 * matches it. What has no reader here (slides, archives) gets 'none': its details and a download.
 */
export function previewKindOf(fileName: string): PreviewKind | 'none' {
	return fileTypeOf(fileName)?.preview ?? 'none';
}
