import { DOMAIN_EVENT_TYPE, MAX_FILE_VERSIONS, type NodeId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import type { FileStorage } from '../files/fileStorage';
import type { MarkReadyInput, UploadRepository } from '../files/uploadRepository';
import type { DomainEvent, EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import { COPY_RECLAIM_AFTER_SECONDS, MAX_COPY_ATTEMPTS } from './copyPolicy';
import type { ClaimedCopyItem, CopyItemFinish, CopyItemOutcome, CopyItemQueue } from './copyPorts';

// Counting a file in its job, with the word of how far the job got, and letting a failed one go.
export type CopyItemCount = {
	readonly copyItems: Pick<CopyItemQueue, 'finish'>;
	readonly uploads: Pick<UploadRepository, 'markReady' | 'discard'>;
	readonly events: EventPublisher;
};

export type RunCopyJobsDependencies = {
	readonly copyItems: Pick<CopyItemQueue, 'claimNext'>;
	readonly storage: Pick<FileStorage, 'copyPublished' | 'deletePublished'>;
	readonly transact: Transact<CopyItemCount>;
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
export function buildRunCopyJobs({ copyItems, storage, transact }: RunCopyJobsDependencies): RunCopyJobs {
	return async function runCopyJobs(): Promise<CopyItemRun> {
		const item = await copyItems.claimNext(COPY_RECLAIM_AFTER_SECONDS);

		if (item === null) {
			return { status: 'idle' };
		}

		if (item.isReady) {
			await finishItem(item, 'copied');

			return { status: 'done', nodeId: item.nodeId };
		}

		// Its worker stopped each time it copied it: copying it once more would stop this one too.
		if (item.attempts > MAX_COPY_ATTEMPTS) {
			await giveUp(item, 'failed');

			return { status: 'failed', nodeId: item.nodeId, error: new Error(`Copy ${item.nodeId} stopped its worker ${String(MAX_COPY_ATTEMPTS)} times`) };
		}

		try {
			await copyItem(item);
		} catch (error) {
			await giveUp(item, 'failed');

			return { status: 'failed', nodeId: item.nodeId, error };
		}

		// Outside the copy's catch: the file is ready by now, so a failure here leaves the item claimed
		// to be taken again, never to undo a copy that worked.
		await finishItem(item, 'copied');

		return { status: 'done', nodeId: item.nodeId };
	};

	async function copyItem(item: ClaimedCopyItem): Promise<void> {
		await storage.copyPublished(item.sourceStorageKey, item.storageKey);

		const markInput: MarkReadyInput = { ownerId: item.ownerId, uploadId: item.nodeId, contentType: item.contentType, maxVersions: MAX_FILE_VERSIONS };
		const marking = await transact(item.ownerId, ({ uploads }) => uploads.markReady(markInput));

		// A copy replaces no file, so it is either ready or no longer pending.
		if (marking.status !== STATUS.ready) {
			throw new Error('The copy was no longer pending');
		}
	}

	// The object goes only with a pending row: a file another claim already made ready keeps its bytes.
	async function giveUp(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<void> {
		const hasDiscarded = await transact(item.ownerId, (ports) => countAndDiscard(ports, item, outcome));

		if (hasDiscarded) {
			await storage.deletePublished([item.storageKey]);
		}
	}

	async function finishItem(item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<void> {
		await transact(item.ownerId, (ports) => countWithEvent(ports, item, outcome));
	}
}

// The item is counted before its row goes: discarding the pending copy deletes it with the row. A
// claim another worker took since leaves the copy to that worker.
async function countAndDiscard(ports: CopyItemCount, item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<boolean> {
	const finish = await countWithEvent(ports, item, outcome);

	if (finish === STATUS.stale) {
		return false;
	}

	return ports.uploads.discard(item.ownerId, item.nodeId);
}

async function countWithEvent({ copyItems, events }: CopyItemCount, item: ClaimedCopyItem, outcome: CopyItemOutcome): Promise<CopyItemFinish> {
	const finish = await copyItems.finish(item, outcome);

	if (finish === STATUS.stale) {
		return finish;
	}

	const type = finish === STATUS.done ? DOMAIN_EVENT_TYPE.copy_finished : DOMAIN_EVENT_TYPE.copy_progressed;
	const progress: DomainEvent = { type, ownerId: item.ownerId, copyJobId: item.jobId, folderId: item.folderId };

	await events.publish(progress);

	return finish;
}
