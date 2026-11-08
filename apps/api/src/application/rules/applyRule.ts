import type { RuleId, UserId } from '@archeion/shared';

import { NameConflictError, NotFoundError } from '../../domain/errors';
import type { DriveNode } from '../../domain/nodes/node';
import { firstMatchingRule } from '../../domain/rules/uploadRule';
import type { NodeRepository } from '../nodes/nodeRepository';
import type { NodeEventLog } from '../shared/nodeEventLog';
import { moveUnderLock } from './organizeUpload';
import type { RuleRepository } from './ruleRepository';

export type ApplyRuleDependencies = {
	readonly rules: RuleRepository;
	readonly nodes: NodeRepository;
	readonly events: NodeEventLog;
};

export type ApplyRuleInput = {
	readonly ownerId: UserId;
	readonly ruleId: RuleId;
};

export type RuleApplication = {
	readonly moved: ReadonlyArray<DriveNode>;
	// Left where they were: the folder already has the name.
	readonly skipped: number;
};

export type ApplyRule = (input: ApplyRuleInput) => Promise<RuleApplication>;

/**
 * Applies a rule to the files already in My files, as it applies to new ones, when the person asks
 * (the rule alone never reaches back). One move at a time, each under the owner's lock: a name taken
 * in the folder leaves that file where it is, as for an upload.
 */
export function buildApplyRule({ rules, nodes, events }: ApplyRuleDependencies): ApplyRule {
	return async function applyRule({ ownerId, ruleId }: ApplyRuleInput): Promise<RuleApplication> {
		const rule = (await rules.list(ownerId)).find((candidate) => candidate.id === ruleId);

		if (rule === undefined) {
			throw new NotFoundError('Rule not found');
		}

		const matching = (await rules.listRootFiles(ownerId)).filter((file) => firstMatchingRule([{ ...rule, isEnabled: true }], file) !== null);
		const moved: Array<DriveNode> = [];

		for (const file of matching) {
			const result = await moveOrSkip(() => nodes.runExclusive(ownerId, (transaction) => moveUnderLock(transaction, file.id, rule.destinationId)));

			if (result !== null) {
				moved.push(result);
				await rules.recordApplied(rule.id);
				await events.record({ kind: 'moved', ownerId, nodeId: file.id, folderId: rule.destinationId });
			}
		}

		return { moved, skipped: matching.length - moved.length };
	};
}

async function moveOrSkip(move: () => Promise<DriveNode | null>): Promise<DriveNode | null> {
	try {
		return await move();
	} catch (error) {
		if (error instanceof NameConflictError) {
			return null;
		}

		throw error;
	}
}
