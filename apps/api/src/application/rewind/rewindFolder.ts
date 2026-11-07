import { MAX_REWIND_DAYS, MAX_REWIND_ITEMS, MS_PER_DAY, type NodeId, type UserId } from '@archeion/shared';

import {
	InvalidRewindDateError,
	ItemLimitReachedError,
	NameConflictError,
	NotFoundError,
	QuotaExceededError,
	RestoreConflictError,
} from '../../domain/errors';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { Clock } from '../shared/clock';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { MoveToTrash } from '../trash/moveToTrash';
import type { RestoreFromTrash } from '../trash/restoreFromTrash';
import type { RestoreFileVersion } from '../versions/restoreFileVersion';
import type { ContentRewind, RewindItem, RewindReader, TrashRewind } from './rewindReader';

export type RewindFolderDependencies = {
	readonly nodes: NodeRepository;
	readonly reader: RewindReader;
	readonly restoreFileVersion: RestoreFileVersion;
	readonly restoreFromTrash: RestoreFromTrash;
	readonly moveToTrash: MoveToTrash;
	readonly events: NodeEventLog;
	readonly clock: Clock;
};

export type RewindInput = {
	readonly ownerId: UserId;
	readonly folderId: NodeId;
	readonly at: Date;
};

export type RewindApplyInput = RewindInput & {
	readonly requestId: string;
	// The plan as the person confirmed it: an item not among these is left as it is.
	readonly itemIds: ReadonlyArray<NodeId>;
};

export type RewindPlan = {
	readonly at: Date;
	readonly versions: ReadonlyArray<ContentRewind>;
	readonly restores: ReadonlyArray<TrashRewind>;
	readonly removals: ReadonlyArray<RewindItem>;
};

export type RewindResult = {
	readonly versions: number;
	readonly restores: number;
	readonly removals: number;
	readonly skipped: number;
};

export type RewindFolder = {
	// What going back would do, changing nothing.
	readonly plan: (input: RewindInput) => Promise<RewindPlan>;
	// Does it, through the same steps a person can undo: the content a file loses becomes a version,
	// and what goes away goes to the trash.
	readonly apply: (input: RewindApplyInput) => Promise<RewindResult>;
};

/**
 * The ids a plan would change, as the person confirms it: the rewind applied later changes these and
 * no others.
 */
export function planItemIds(plan: RewindPlan): ReadonlyArray<NodeId> {
	return [...plan.versions, ...plan.restores, ...plan.removals].map((item) => item.id);
}

// What a step meets when the drive changed since the plan: the rewind goes on without that item.
const SKIPPABLE_ERRORS = [RestoreConflictError, NotFoundError, NameConflictError, ItemLimitReachedError, QuotaExceededError] as const;

/**
 * Puts a folder and everything below it back as it was at a moment, as far as the drive can tell:
 * the content of each file, what was deleted since and what was made since. Renames and moves are
 * not undone. What made since goes first, so a name it took is free for what comes back.
 */
export function buildRewindFolder(dependencies: RewindFolderDependencies): RewindFolder {
	const { nodes, reader, clock } = dependencies;

	async function plan(input: RewindInput): Promise<RewindPlan> {
		const now = clock().getTime();
		const isTooOld = input.at.getTime() < now - MAX_REWIND_DAYS * MS_PER_DAY;
		const isFuture = input.at.getTime() > now;

		if (isTooOld || isFuture) {
			throw new InvalidRewindDateError('The moment is in the future, or older than the trash keeps');
		}

		const folder = await nodes.findOwnedFolder(input.ownerId, input.folderId);

		if (folder === null) {
			throw new NotFoundError('Folder not found');
		}

		const query = { ...input, limit: MAX_REWIND_ITEMS };
		const [versions, restores, removals] = await Promise.all([
			reader.listContentChanges(query),
			reader.listTrashedSince(query),
			reader.listCreatedSince(query),
		]);

		return { at: input.at, versions, restores, removals };
	}

	async function apply(input: RewindApplyInput): Promise<RewindResult> {
		const confirmed = new Set(input.itemIds);
		const isConfirmed = (item: RewindItem): boolean => confirmed.has(item.id);
		const current = await plan(input);
		const changes = {
			versions: current.versions.filter(isConfirmed),
			restores: current.restores.filter(isConfirmed),
			removals: current.removals.filter(isConfirmed),
		};
		const removed = await countDone(changes.removals, (item) =>
			dependencies.moveToTrash({ ownerId: input.ownerId, nodeId: item.id, requestId: input.requestId }),
		);
		const restored = await countDone(changes.restores, (item) =>
			dependencies.restoreFromTrash({ ownerId: input.ownerId, items: [{ batchId: item.batchId }], requestId: input.requestId }),
		);
		const reverted = await countDone(changes.versions, (item) =>
			dependencies.restoreFileVersion({ ownerId: input.ownerId, fileId: item.id, versionId: item.versionId }),
		);
		const attempted = changes.removals.length + changes.restores.length + changes.versions.length;

		await dependencies.events.record({ kind: 'rewound', ownerId: input.ownerId, nodeId: input.folderId, rewoundTo: input.at });

		return { versions: reverted, restores: restored, removals: removed, skipped: attempted - reverted - restored - removed };
	}

	return { plan, apply };
}

// One at a time, as each takes the owner's lock. A step that no longer fits (a name taken since, an
// item gone, a full account) is skipped rather than stopping the rest; any other failure stops it.
async function countDone<TItem>(items: ReadonlyArray<TItem>, step: (item: TItem) => Promise<unknown>): Promise<number> {
	let done = 0;

	for (const item of items) {
		try {
			await step(item);
			done += 1;
		} catch (error) {
			if (!isSkippable(error)) {
				throw error;
			}
		}
	}

	return done;
}

function isSkippable(error: unknown): boolean {
	return SKIPPABLE_ERRORS.some((errorClass) => error instanceof errorClass);
}
