import type { ContentReader, ReadContent } from '../../application/contents/contentReader';
import type { DownloadUrlSigner } from '../../application/files/downloadUrlSigner';
import { contentKindOf } from '../../domain/files/readableContent';
import type { StoredFile } from '../../domain/nodes/node';
import { createAbandonedWorkGate, StillBusyError } from './deadline';
import { extractContent } from './extractContent';

// Bigger files are left unread: parsing them in the API process would cost more than it gives.
const MAX_READ_BYTES = 25_000_000;
const READ_URL_TTL_SECONDS = 60;
// A slow storage answer fails the read, and the indexer tries the file again later; a file that takes
// longer than this to parse is left unread, so one crafted PDF cannot hold the background tasks behind it.
const FETCH_TIMEOUT_MS = 30_000;
const EXTRACT_TIMEOUT_MS = 60_000;
const UNREADABLE: ReadContent = { status: 'unreadable' };

/**
 * Reads a file the way a browser downloads it, through a short-lived signed link, so the API needs
 * no storage call of its own; then extracts its text. In production a Lambda takes this over.
 */
export function createFetchingContentReader(signer: DownloadUrlSigner): ContentReader {
	const extractions = createAbandonedWorkGate(EXTRACT_TIMEOUT_MS);

	async function read(file: StoredFile): Promise<ReadContent> {
		const kind = contentKindOf(file.contentType);
		const isTooLarge = file.sizeBytes > MAX_READ_BYTES;
		const isUnreadable = kind === null || isTooLarge;

		if (isUnreadable) {
			return UNREADABLE;
		}

		const { url } = await signer.sign(file, READ_URL_TTL_SECONDS);
		const response = await fetch(url, { signal: AbortSignal.timeout(FETCH_TIMEOUT_MS) });

		if (!response.ok) {
			throw new Error(`Storage answered ${String(response.status)} for the file's content`);
		}

		const bytes = new Uint8Array(await response.arrayBuffer());

		try {
			return await extractions.run(() => extractContent(kind, bytes));
		} catch (error) {
			// A parse given up on before still runs: this file waits for a later round, unread but not
			// unreadable.
			if (error instanceof StillBusyError) {
				throw error;
			}

			// Damaged, not what its type says (the upload check only looks at the start), or past the
			// deadline: there is nothing to index, and trying again would not change that.
			return UNREADABLE;
		}
	}

	return { read };
}
