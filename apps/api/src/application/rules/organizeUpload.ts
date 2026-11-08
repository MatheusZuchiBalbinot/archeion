import { NODE_KIND, type NodeId, type UserId } from '@archeion/shared';

import { NameConflictError } from '../../domain/errors';
import type { DriveNode, StoredFile } from '../../domain/nodes/node';
import { firstMatchingRule } from '../../domain/rules/uploadRule';
import type { NodeRepository, NodeTransaction } from '../nodes/nodeRepository';
import type { NodeEventLog } from '../shared/nodeEventLog';
import type { RuleRepository } from './ruleRepository';

export type OrganizeUploadDependencies = {
	readonly rules: RuleRepository;
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
};

export type OrganizeUploadInput = {
	readonly ownerId: UserId;
	readonly file: StoredFile;
};

export type OrganizeUpload = (input: OrganizeUploadInput) => Promise<StoredFile>;

/**
 * Moves a new file the way the owner's rules say. Only files that land in My files: a file sent
 * into a folder on purpose stays there. A destination that already has the name leaves the file
 * where it is, rather than renaming it behind the person's back.
 */
export function buildOrganizeUpload({ rules, nodes, events }: OrganizeUploadDependencies): OrganizeUpload {
	return async function organizeUpload({ ownerId, file }: OrganizeUploadInput): Promise<StoredFile> {
		const parent = await nodes.findOwnedFolder(ownerId, file.parentId);
		// A missing parent means the file moved on meanwhile: nothing to sort either.
		const isInMyFiles = parent !== null && parent.parentId === null;

		if (!isInMyFiles) {
			return file;
		}

		const rule = firstMatchingRule(await rules.list(ownerId), file);
		const isAlreadyThere = rule?.destinationId === file.parentId;

		if (rule === null || isAlreadyThere) {
			return file;
		}

		try {
			const moved = await nodes.runExclusive(ownerId, (transaction) => moveUnderLock(transaction, file.id, rule.destinationId));

			if (moved === null) {
				return file;
			}

			await rules.recordApplied(rule.id);
			await events.record({ kind: 'moved', ownerId, nodeId: file.id, folderId: rule.destinationId });

			return moved.kind === NODE_KIND.file ? moved : file;
		} catch (error) {
			if (error instanceof NameConflictError) {
				return file;
			}

			throw error;
		}
	};
}

// The rules were read before the lock: the destination, or the file itself, may have gone to the
// trash since. A file moved into a trashed folder would stay visible inside it, and the folder
// could then never be emptied from the trash.
export async function moveUnderLock(transaction: NodeTransaction, fileId: NodeId, destinationId: NodeId): Promise<DriveNode | null> {
	const [destination, file] = await Promise.all([transaction.findOwnedFolder(destinationId), transaction.findOwnedNode(fileId)]);
	const isStillPossible = destination !== null && file !== null;

	if (!isStillPossible) {
		return null;
	}

	return transaction.update(fileId, { parentId: destinationId });
}
