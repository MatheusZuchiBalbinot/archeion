import type { NodeId, RuleFileType, RuleId, UserId } from '@archeion/shared';

import type { UploadRule } from '../../domain/rules/uploadRule';

// A rule as its owner sees it: where it sends files, and how many it moved.
export type RuleView = UploadRule & {
	readonly destination: { readonly id: NodeId; readonly name: string; readonly isRoot: boolean };
	readonly appliedCount: number;
	readonly createdAt: Date;
};

export type NewRule = {
	readonly ownerId: UserId;
	readonly nameContains: string;
	readonly fileType: RuleFileType | null;
	readonly destinationId: NodeId;
};

export interface RuleRepository {
	// In the order they apply; rules whose folder is in the trash are left out.
	list(ownerId: UserId): Promise<ReadonlyArray<RuleView>>;
	// Under the owner's lock, so two at once cannot pass the limit together. Null when the
	// destination is not the owner's folder (or is in the trash); throws past MAX_RULES.
	create(rule: NewRule, maxRules: number): Promise<RuleView | null>;
	setEnabled(ownerId: UserId, ruleId: RuleId, isEnabled: boolean): Promise<RuleView | null>;
	// False when there was no such rule of the owner.
	remove(ownerId: UserId, ruleId: RuleId): Promise<boolean>;
	recordApplied(ruleId: RuleId): Promise<void>;
}
