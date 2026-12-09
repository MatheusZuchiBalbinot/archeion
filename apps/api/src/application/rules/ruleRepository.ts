import type { NodeId, RuleFileType, RuleId, RuleMove, UserId } from '@archeion/shared';

import type { RuleTarget, UploadRule } from '../../domain/rules/uploadRule';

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

// What is left out stays as it was.
export type RuleChanges = {
	readonly isEnabled?: boolean;
	readonly nameContains?: string;
	readonly fileType?: RuleFileType | null;
	readonly destinationId?: NodeId;
};

export type RootFile = RuleTarget & { readonly id: NodeId; readonly parentId: NodeId };

export type RuleCreation =
	| { readonly status: 'created'; readonly rule: RuleView }
	| { readonly status: 'targetNotFound' }
	| { readonly status: 'limitReached' };

export interface RuleRepository {
	// In the order they apply; rules whose folder is in the trash are left out.
	list(ownerId: UserId): Promise<ReadonlyArray<RuleView>>;
	// Under the owner's lock, so two at once cannot pass the limit together.
	create(rule: NewRule, maxRules: number): Promise<RuleCreation>;
	// Null when there is no such rule of the owner, or the new folder is not the owner's (or in the trash).
	update(ownerId: UserId, ruleId: RuleId, changes: RuleChanges): Promise<RuleView | null>;
	// Under the owner's lock; at either end the rule stays. Null when there is no such rule of the owner.
	move(ownerId: UserId, ruleId: RuleId, direction: RuleMove): Promise<RuleView | null>;
	// Right in My files, not in its folders.
	listRootFiles(ownerId: UserId): Promise<ReadonlyArray<RootFile>>;
	// False when there was no such rule of the owner.
	remove(ownerId: UserId, ruleId: RuleId): Promise<boolean>;
	recordApplied(ruleId: RuleId): Promise<void>;
}
