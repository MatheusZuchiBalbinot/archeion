import { MAX_RULES, nodeIdSchema, ruleIdSchema, type NodeId, type RuleFileType, type RuleId, type RuleMove, type UserId } from '@archeion/shared';

import { STATUS } from '../../constants/archeion';
import { NotFoundError, RuleLimitReachedError } from '../../domain/errors';
import { firstMatchingRule, type UploadRule } from '../../domain/rules/uploadRule';
import type { RuleChanges, RuleRepository, RuleView } from './ruleRepository';

// Ids a typed rule has not got yet; only its words and kind are read.
const CANDIDATE_RULE_ID = '00000000-0000-0000-0000-000000000000';

export type CreateRuleInput = {
	readonly ownerId: UserId;
	readonly nameContains: string;
	readonly fileType: RuleFileType | null;
	readonly destinationId: NodeId;
};

export type RuleTargetInput = {
	readonly ownerId: UserId;
	readonly ruleId: RuleId;
};

export type UpdateRuleInput = RuleTargetInput & {
	readonly changes: RuleChanges;
};

export type MoveRuleInput = RuleTargetInput & {
	readonly direction: RuleMove;
};

export type RuleMatchesInput = {
	readonly ownerId: UserId;
	readonly nameContains: string;
	readonly fileType: RuleFileType | null;
};

export type ManageRules = {
	readonly list: (ownerId: UserId) => Promise<ReadonlyArray<RuleView>>;
	readonly create: (input: CreateRuleInput) => Promise<RuleView>;
	readonly update: (input: UpdateRuleInput) => Promise<RuleView>;
	readonly move: (input: MoveRuleInput) => Promise<RuleView>;
	// How many files in My files a rule with these words and kind would move now.
	readonly countMatches: (input: RuleMatchesInput) => Promise<number>;
	readonly remove: (input: RuleTargetInput) => Promise<void>;
};

/**
 * The owner's rules: list them, make one for one of their folders, turn one off or on, delete one.
 * Anything of someone else is a 404.
 */
export function buildManageRules(rules: RuleRepository): ManageRules {
	async function create(input: CreateRuleInput): Promise<RuleView> {
		const created = await rules.create(input, MAX_RULES);

		if (created.status === STATUS.targetNotFound) {
			throw new NotFoundError('Folder not found');
		}

		if (created.status === STATUS.limitReached) {
			throw new RuleLimitReachedError('There are as many rules as there may be');
		}

		return created.rule;
	}

	// A rule of someone else and a folder of someone else are the same 404.
	async function update(input: UpdateRuleInput): Promise<RuleView> {
		const updated = await rules.update(input.ownerId, input.ruleId, input.changes);

		if (updated === null) {
			throw new NotFoundError('Rule not found');
		}

		return updated;
	}

	async function move(input: MoveRuleInput): Promise<RuleView> {
		const moved = await rules.move(input.ownerId, input.ruleId, input.direction);

		if (moved === null) {
			throw new NotFoundError('Rule not found');
		}

		return moved;
	}

	async function countMatches(input: RuleMatchesInput): Promise<number> {
		const candidate = candidateRuleOf(input);
		const files = await rules.listRootFiles(input.ownerId);

		return files.filter((file) => firstMatchingRule([candidate], file) !== null).length;
	}

	async function remove(input: RuleTargetInput): Promise<void> {
		const isRemoved = await rules.remove(input.ownerId, input.ruleId);

		if (!isRemoved) {
			throw new NotFoundError('Rule not found');
		}
	}

	return { list: (ownerId) => rules.list(ownerId), create, update, move, countMatches, remove };
}

// A rule as typed, before it exists: matched as an enabled one would be.
export function candidateRuleOf(input: RuleMatchesInput): UploadRule {
	return {
		id: ruleIdSchema.parse(CANDIDATE_RULE_ID),
		nameContains: input.nameContains,
		fileType: input.fileType,
		destinationId: nodeIdSchema.parse(CANDIDATE_RULE_ID),
		isEnabled: true,
	};
}
