import { NODE_KIND, type NodeId, type RuleId, type UserId } from '@archeion/shared';

import { NameConflictError } from '../../domain/errors';
import type { DriveNode, StoredFile } from '../../domain/nodes/node';
import { firstMatchingRule } from '../../domain/rules/uploadRule';
import type { NodeRepository, NodeTransaction } from '../nodes/nodeRepository';
import type { EventPublisher } from '../shared/domainEvents';
import type { Transact } from '../shared/transact';
import type { RuleRepository } from './ruleRepository';

export type OrganizeUploadDependencies = {
	readonly rules: RuleRepository;
	readonly nodes: NodeRepository;
	readonly transact: Transact<RuleMove>;
};

// What a file moved by a rule writes in one transaction: the move, the rule's count, the event.
export type RuleMove = {
	readonly nodes: NodeRepository;
	readonly rules: RuleRepository;
	readonly events: EventPublisher;
};

export type RuleMoveInput = {
	readonly ownerId: UserId;
	readonly ruleId: RuleId;
	readonly fileId: NodeId;
	// Where the file was: My files, the only place a rule takes files from.
	readonly fromFolderId: NodeId;
	readonly destinationId: NodeId;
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
export function buildOrganizeUpload({ rules, nodes, transact }: OrganizeUploadDependencies): OrganizeUpload {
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

		const move: RuleMoveInput = { ownerId, ruleId: rule.id, fileId: file.id, fromFolderId: file.parentId, destinationId: rule.destinationId };

		try {
			const moved = await transact(ownerId, (ports) => moveByRule(ports, move));

			return moved?.kind === NODE_KIND.file ? moved : file;
		} catch (error) {
			if (error instanceof NameConflictError) {
				return file;
			}

			throw error;
		}
	};
}

/**
 * Moves one file where a rule sends it, counting the rule and telling of the move: null when it
 * could no longer go. A name taken there throws NameConflictError, and nothing is written.
 */
export async function moveByRule({ nodes, rules, events }: RuleMove, move: RuleMoveInput): Promise<DriveNode | null> {
	const { ownerId, ruleId, fileId, fromFolderId, destinationId } = move;
	const moved = await nodes.runExclusive(ownerId, (transaction) => moveUnderLock(transaction, fileId, destinationId));

	if (moved === null) {
		return null;
	}

	await rules.recordApplied(ruleId);
	await events.publish({ type: 'items_moved', ownerId, nodeIds: [fileId], fromFolderIds: [fromFolderId], toFolderId: destinationId });

	return moved;
}

// The rules were read before the lock: the destination, or the file itself, may have gone to the
// trash since. A file moved into a trashed folder would stay visible inside it, and the folder
// could then never be emptied from the trash.
async function moveUnderLock(transaction: NodeTransaction, fileId: NodeId, destinationId: NodeId): Promise<DriveNode | null> {
	const [destination, file] = await Promise.all([transaction.findOwnedFolder(destinationId), transaction.findOwnedNode(fileId)]);
	const isStillPossible = destination !== null && file !== null;

	if (!isStillPossible) {
		return null;
	}

	return transaction.update(fileId, { parentId: destinationId });
}
