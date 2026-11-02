import { unzipSync } from 'fflate';

/**
 * How many bytes the files inside a zip (a .xlsx, a .docx) say they take once unpacked, read from
 * the zip's own directory without unpacking anything. Null for what is not a zip. A reader can
 * refuse a file that would balloon in memory (a zip bomb) before it opens it.
 */
export function expandedSizeOf(bytes: Uint8Array): number | null {
	let total = 0;

	try {
		// The filter sees each entry's declared size and keeps none: nothing is inflated.
		unzipSync(bytes, {
			filter: (file) => {
				total += file.originalSize;

				return false;
			},
		});
	} catch {
		return null;
	}

	return total;
}
