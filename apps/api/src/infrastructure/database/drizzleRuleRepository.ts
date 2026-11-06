import { and, asc, count, eq, sql } from 'drizzle-orm';

import { ruleFileTypeSchema, ruleIdSchema, type RuleId, type UserId } from '@archeion/shared';

import type { NewRule, RuleRepository, RuleView } from '../../application/rules/ruleRepository';
import { RuleLimitReachedError } from '../../domain/errors';
import { isOpenFolder, isOutsideTrash, ownedBy, reachableBy } from './access';
import { lockOwner } from './accountUsage';
import type { Database, Executor } from './database';
import { toNodeId } from './rowMapping';
import { nodes, uploadRules } from './schema';

type RuleRow = {
	readonly id: string;
	readonly nameContains: string;
	readonly fileType: string | null;
	readonly destinationId: string;
	readonly destinationName: string;
	readonly destinationIsRoot: boolean;
	readonly isEnabled: boolean;
	readonly appliedCount: number;
	readonly createdAt: Date;
};

const ruleColumns = {
	id: uploadRules.id,
	nameContains: uploadRules.nameContains,
	fileType: uploadRules.fileType,
	destinationId: uploadRules.destinationId,
	destinationName: nodes.name,
	destinationIsRoot: sql<boolean>`${nodes.parentId} is null`,
	isEnabled: uploadRules.isEnabled,
	appliedCount: uploadRules.appliedCount,
	createdAt: uploadRules.createdAt,
};

// A rule whose folder is in the trash sends nothing anywhere, and is not listed.
const hasVisibleDestination = and(eq(nodes.id, uploadRules.destinationId), isOutsideTrash);

export function createRuleRepository(database: Database): RuleRepository {
	return { list, create, setEnabled, remove, recordApplied };

	async function list(ownerId: UserId): Promise<ReadonlyArray<RuleView>> {
		const rows = await selectRules(database).where(ownedBy(ownerId, uploadRules.ownerId)).orderBy(asc(uploadRules.createdAt), asc(uploadRules.id));

		return rows.map(toRuleView);
	}

	function create(rule: NewRule, maxRules: number): Promise<RuleView | null> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, rule.ownerId);

			const isOwnFolder = and(eq(nodes.id, rule.destinationId), reachableBy(rule.ownerId), isOpenFolder);
			const [folder] = await transaction.select({ id: nodes.id }).from(nodes).where(isOwnFolder);

			if (folder === undefined) {
				return null;
			}

			// Counted as the list shows them: a rule whose folder is in the trash leaves its place free, and
			// restoring the folder may take the rules past the limit.
			const [existing] = await transaction
				.select({ total: count() })
				.from(uploadRules)
				.innerJoin(nodes, hasVisibleDestination)
				.where(ownedBy(rule.ownerId, uploadRules.ownerId));
			const isFull = (existing?.total ?? 0) >= maxRules;

			if (isFull) {
				throw new RuleLimitReachedError('There are as many rules as there may be');
			}

			const [inserted] = await transaction.insert(uploadRules).values(rule).returning({ id: uploadRules.id });

			return inserted === undefined ? null : findView(transaction, rule.ownerId, ruleIdSchema.parse(inserted.id));
		});
	}

	async function setEnabled(ownerId: UserId, ruleId: RuleId, isEnabled: boolean): Promise<RuleView | null> {
		const updated = await database
			.update(uploadRules)
			.set({ isEnabled })
			.where(and(eq(uploadRules.id, ruleId), ownedBy(ownerId, uploadRules.ownerId)))
			.returning({ id: uploadRules.id });

		return updated.length === 0 ? null : findView(database, ownerId, ruleId);
	}

	async function remove(ownerId: UserId, ruleId: RuleId): Promise<boolean> {
		const removed = await database
			.delete(uploadRules)
			.where(and(eq(uploadRules.id, ruleId), ownedBy(ownerId, uploadRules.ownerId)))
			.returning({ id: uploadRules.id });

		return removed.length > 0;
	}

	async function recordApplied(ruleId: RuleId): Promise<void> {
		await database
			.update(uploadRules)
			.set({ appliedCount: sql`${uploadRules.appliedCount} + 1` })
			.where(eq(uploadRules.id, ruleId));
	}
}

function selectRules(executor: Executor) {
	return executor.select(ruleColumns).from(uploadRules).innerJoin(nodes, hasVisibleDestination).$dynamic();
}

async function findView(executor: Executor, ownerId: UserId, ruleId: RuleId): Promise<RuleView | null> {
	const [row] = await selectRules(executor).where(and(eq(uploadRules.id, ruleId), ownedBy(ownerId, uploadRules.ownerId)));

	return row === undefined ? null : toRuleView(row);
}

function toRuleView(row: RuleRow): RuleView {
	const destinationId = toNodeId(row.destinationId);

	return {
		id: ruleIdSchema.parse(row.id),
		nameContains: row.nameContains,
		fileType: row.fileType === null ? null : ruleFileTypeSchema.parse(row.fileType),
		destinationId,
		destination: { id: destinationId, name: row.destinationName, isRoot: row.destinationIsRoot },
		isEnabled: row.isEnabled,
		appliedCount: row.appliedCount,
		createdAt: row.createdAt,
	};
}
