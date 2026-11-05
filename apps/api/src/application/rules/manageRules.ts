import { MAX_RULES, type NodeId, type RuleFileType, type RuleId, type UserId } from '@archeion/shared';

import { NotFoundError } from '../../domain/errors';
import type { RuleRepository, RuleView } from './ruleRepository';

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

export type SetRuleEnabledInput = RuleTargetInput & {
	readonly isEnabled: boolean;
};

export type ManageRules = {
	readonly list: (ownerId: UserId) => Promise<ReadonlyArray<RuleView>>;
	readonly create: (input: CreateRuleInput) => Promise<RuleView>;
	readonly setEnabled: (input: SetRuleEnabledInput) => Promise<RuleView>;
	readonly remove: (input: RuleTargetInput) => Promise<void>;
};

/**
 * The owner's rules: list them, make one for one of their folders, turn one off or on, delete one.
 * Anything of someone else is a 404.
 */
export function buildManageRules(rules: RuleRepository): ManageRules {
	async function create(input: CreateRuleInput): Promise<RuleView> {
		const created = await rules.create(input, MAX_RULES);

		if (created === null) {
			throw new NotFoundError('Folder not found');
		}

		return created;
	}

	async function setEnabled(input: SetRuleEnabledInput): Promise<RuleView> {
		const updated = await rules.setEnabled(input.ownerId, input.ruleId, input.isEnabled);

		if (updated === null) {
			throw new NotFoundError('Rule not found');
		}

		return updated;
	}

	async function remove(input: RuleTargetInput): Promise<void> {
		const isRemoved = await rules.remove(input.ownerId, input.ruleId);

		if (!isRemoved) {
			throw new NotFoundError('Rule not found');
		}
	}

	return { list: (ownerId) => rules.list(ownerId), create, setEnabled, remove };
}
