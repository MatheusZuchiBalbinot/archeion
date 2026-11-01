import type { NodeId, UserId } from '@archeion/shared';

import { DOCUMENT_HINT_WORDS } from '../../domain/documents/documentHints';
import { AssistantFailedError, NothingToReadError } from '../../domain/errors';
import type { FileFieldsRepository } from './fileFieldsRepository';
import type { ReadFileFields } from './readFileFields';

export type ReadDocumentBatchDependencies = {
	readonly fields: FileFieldsRepository;
	readonly readFileFields: ReadFileFields;
};

export type DocumentBatchResult = {
	readonly read: number;
	// Ones the model gave nothing usable for: they stay unread, and are not asked again in this run.
	readonly failed: number;
	readonly remaining: number;
};

export type ReadDocumentBatch = {
	// How many files look like documents and have no fields read yet.
	readonly pending: (ownerId: UserId) => Promise<number>;
	// Reads the fields of the next few, each a request on the owner's daily allowance (past it, the
	// whole batch stops with that error).
	readonly readNext: (ownerId: UserId) => Promise<DocumentBatchResult>;
};

// A few per request: each is a call to the model, and the page shows progress between batches.
export const DOCUMENT_BATCH_SIZE = 3;

/**
 * Reading many documents at once, a batch per request, only among the files whose text reads like
 * a document, so the model is not asked about a shopping list.
 */
export function buildReadDocumentBatch({ fields, readFileFields }: ReadDocumentBatchDependencies): ReadDocumentBatch {
	async function pending(ownerId: UserId): Promise<number> {
		return (await fields.listUnread(ownerId, DOCUMENT_HINT_WORDS, 0)).total;
	}

	async function readNext(ownerId: UserId): Promise<DocumentBatchResult> {
		const unread = await fields.listUnread(ownerId, DOCUMENT_HINT_WORDS, DOCUMENT_BATCH_SIZE);
		let read = 0;

		for (const fileId of unread.fileIds) {
			read += (await readOne(ownerId, fileId)) ? 1 : 0;
		}

		const failed = unread.fileIds.length - read;

		return { read, failed, remaining: unread.total - read };
	}

	async function readOne(ownerId: UserId, fileId: NodeId): Promise<boolean> {
		try {
			await readFileFields.extract({ ownerId, fileId });

			return true;
		} catch (error) {
			// The file changed or its text went since the list was made, or the model gave no fields.
			if (error instanceof NothingToReadError || error instanceof AssistantFailedError) {
				return false;
			}

			throw error;
		}
	}

	return { pending, readNext };
}
