import { MAX_FILE_VERSIONS, type NodeId } from '@archeion/shared';

import type { FileStorage } from '../files/fileStorage';
import type { UploadRepository } from '../files/uploadRepository';
import { COPY_RECLAIM_AFTER_SECONDS } from './copyPolicy';
import type { ClaimedCopyItem, CopyItemOutcome, CopyRepository } from './copyRepository';

export type RunCopyJobsDependencies = {
	readonly copies: Pick<CopyRepository, 'claimNextItem' | 'finishItem'>;
	readonly uploads: Pick<UploadRepository, 'markReady' | 'discard'>;
	readonly storage: Pick<FileStorage, 'copyPublished' | 'deletePublished'>;
};

export type CopyItemRun =
	| { readonly status: 'idle' }
	| { readonly status: 'done'; readonly nodeId: NodeId }
	| { readonly status: 'failed'; readonly nodeId: NodeId; readonly error: unknown };

// Copies the oldest file waiting, if any; the worker calls it in rounds.
export type RunCopyJobs = () => Promise<CopyItemRun>;

/**
 * One file of a folder's copy: its object copied in storage, then made ready as an upload is. A file
 * whose original is gone by then (emptied from the trash) is given up: its slot and bytes go back and
 * the job counts it as failed. The others keep going.
 */
export function buildRunCopyJobs({ copies, uploads, storage }: RunCopyJobsDependencies): RunCopyJobs {
	return async function runCopyJobs(): Promise<CopyItemRun> {
		const item = await copies.claimNextItem(COPY_RECLAIM_AFTER_SECONDS);

		if (item === null) {
			return { status: 'idle' };
		}

		if (item.isReady) {
			await copies.finishItem(item, 'copied');

			return { status: 'done', nodeId: item.nodeId };
		}

		try {
			await copyItem(item);
		} catch (error) {
			await giveUp(item, 'failed');

			return { status: 'failed', nodeId: item.nodeId, error };
		}

		// Outside the copy's catch: the file is ready by now, so a failure here leaves the item claimed
		// to be taken again, never to undo a copy that worked.
		await copies.finishItem(item, 'copied');

		return { status: 'done', nodeId: item.nodeId };
	};

	async function copyItem(item: ClaimedCopyItem): Promise<void> {
		await storage.copyPublished(item.sourceStorageKey, item.storageKey);

		const published = await uploads.markReady({
			ownerId: item.ownerId,
			uploadId: item.nodeId,
			contentType: item.contentType,
			maxVersions: MAX_FILE_VERSIONS,
			newFileEvent: null,
		});

		if (published === null) {
			throw new Error('The copy was no longer pending');
		}
	}

	// The item is counted before its row goes: discarding the pending copy deletes it with the row. The
	// object goes only with a pending row: a file another claim already made ready keeps its bytes.
	async function giveUp(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<void> {
		await copies.finishItem(item, outcome);

		const hasDiscarded = await uploads.discard(item.ownerId, item.nodeId);

		if (hasDiscarded) {
			await storage.deletePublished([item.storageKey]);
		}
	}
}
