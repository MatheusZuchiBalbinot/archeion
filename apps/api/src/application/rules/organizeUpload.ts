import type { UserId } from '@archeion/shared';

import { NameConflictError } from '../../domain/errors';
import type { StoredFile } from '../../domain/nodes/node';
import { firstMatchingRule } from '../../domain/rules/uploadRule';
import type { NodeEventLog } from '../activity/nodeEventLog';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { RuleRepository } from './ruleRepository';

export type OrganizeUploadDependencies = {
	readonly rules: RuleRepository;
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
};

export type OrganizeUpload = (input: { readonly ownerId: UserId; readonly file: StoredFile }) => Promise<StoredFile>;

/**
 * Moves a new file the way the owner's rules say. Only files that land in My files: a file sent
 * into a folder on purpose stays there. A destination that already has the name leaves the file
 * where it is, rather than renaming it behind the person's back.
 */
export function buildOrganizeUpload({ rules, nodes, events }: OrganizeUploadDependencies): OrganizeUpload {
	return async function organizeUpload({ ownerId, file }): Promise<StoredFile> {
		const parent = await nodes.findOwnedFolder(ownerId, file.parentId);

		if (parent?.parentId !== null) {
			return file;
		}

		const rule = firstMatchingRule(await rules.list(ownerId), file);
		const isAlreadyThere = rule?.destinationId === file.parentId;

		if (rule === null || isAlreadyThere) {
			return file;
		}

		try {
			const moved = await nodes.runExclusive(ownerId, (transaction) => transaction.update(file.id, { parentId: rule.destinationId }));

			await rules.recordApplied(rule.id);
			await events.record({ kind: 'moved', ownerId, nodeId: file.id, folderId: rule.destinationId });

			return moved.kind === 'file' ? moved : file;
		} catch (error) {
			if (error instanceof NameConflictError) {
				return file;
			}

			throw error;
		}
	};
}
