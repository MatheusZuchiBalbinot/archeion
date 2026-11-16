import type { NodeId } from '@archeion/shared';

import { READABLE_CONTENT_TYPES } from '../../domain/files/readableContent';
import type { StoredFile } from '../../domain/nodes/node';
import type { ContentReader } from './contentReader';
import type { ContentResult, FileContentRepository } from './fileContentRepository';

export type IndexUnreadContentsDependencies = {
	readonly contents: FileContentRepository;
	readonly reader: ContentReader;
};

export type IndexFailure = {
	readonly fileId: NodeId;
	readonly error: unknown;
};

export type IndexRound = {
	readonly indexed: number;
	readonly failures: ReadonlyArray<IndexFailure>;
};

export type IndexUnreadContents = () => Promise<IndexRound>;

type ReadAttempt = {
	readonly result: ContentResult;
	readonly sha256: string | null;
	readonly failure: IndexFailure | null;
};

// A few files per round: the round runs on a timer beside the requests, and a PDF can be slow.
const FILES_PER_ROUND = 4;

// A failure to reach the bytes (a timeout, the storage down) passes; trying again every round would
// only keep a broken file ahead of the new ones.
export const FAILED_READ_RETRY_SECONDS = 60 * 60;

// A file whose bytes are gone fails on every try: past a few, it waits for new content instead of
// filling the log each hour for ever.
export const MAX_FAILED_READS = 5;

/**
 * Reads the content of files nobody read yet (new uploads, new versions, files from before the
 * index existed), so the search and the assistant can look inside them.
 */
export function buildIndexUnreadContents({ contents, reader }: IndexUnreadContentsDependencies): IndexUnreadContents {
	return async function indexUnreadContents(): Promise<IndexRound> {
		const query = {
			contentTypes: READABLE_CONTENT_TYPES,
			retryFailedAfterSeconds: FAILED_READ_RETRY_SECONDS,
			maxFailedReads: MAX_FAILED_READS,
			limit: FILES_PER_ROUND,
		};

		await contents.markUnreadableRead(READABLE_CONTENT_TYPES);

		const files = await contents.listUnread(query);
		const failures: IndexFailure[] = [];

		// One at a time: a round is meant to stay light beside the requests.
		for (const file of files) {
			const attempt = await readSafely(file);

			await contents.save({ file, result: attempt.result, sha256: attempt.sha256 });

			if (attempt.failure !== null) {
				failures.push(attempt.failure);
			}
		}

		return { indexed: files.length, failures };
	};

	async function readSafely(file: StoredFile): Promise<ReadAttempt> {
		try {
			const reading = await reader.read(file);

			return { result: reading.content, sha256: reading.sha256, failure: null };
		} catch (error) {
			return { result: { status: 'failed' }, sha256: null, failure: { fileId: file.id, error } };
		}
	}
}
