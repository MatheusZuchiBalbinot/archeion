import { and, asc, count, eq, isNull, sql } from 'drizzle-orm';
import { alias } from 'drizzle-orm/pg-core';

import {
	NODE_KIND,
	RULE_MOVE,
	ruleFileTypeSchema,
	ruleIdSchema,
	type RuleId,
	type RuleMove,
	type UserId,
} from '@archeion/shared';

import type {
	NewRule,
	RootFile,
	RuleChanges,
	RuleCreation,
	RuleRepository,
	RuleView,
} from '../../application/rules/ruleRepository';
import { STATUS } from '../../constants/archeion';
import { isOpenFolder, isVisible, notTrashed, ownedBy, reachableBy } from './access';
import { lockOwner } from './accountUsage';
import type { Database, Executor } from './database';
import { firstRow, toNodeId } from './rowMapping';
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
const hasVisibleDestination = and(eq(nodes.id, uploadRules.destinationId), notTrashed());

export function createRuleRepository(database: Database): RuleRepository {
	return { list, create, update, move, listRootFiles, remove, recordApplied };

	async function list(ownerId: UserId): Promise<ReadonlyArray<RuleView>> {
		const rows = await selectRules(database)
			.where(ownedBy(ownerId, uploadRules.ownerId))
			.orderBy(asc(uploadRules.position), asc(uploadRules.id));

		return rows.map(toRuleView);
	}

	function create(rule: NewRule, maxRules: number): Promise<RuleCreation> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, rule.ownerId);

			const isOwnFolder = and(eq(nodes.id, rule.destinationId), reachableBy(rule.ownerId), isOpenFolder);
			const [folder] = await transaction.select({ id: nodes.id }).from(nodes).where(isOwnFolder);

			if (folder === undefined) {
				return { status: STATUS.targetNotFound };
			}

			// Counted as the list shows them: a rule whose folder is in the trash leaves its place free, and
			// restoring the folder may take the rules past the limit.
			const existing = firstRow(
				await transaction
					.select({ total: count() })
					.from(uploadRules)
					.innerJoin(nodes, hasVisibleDestination)
					.where(ownedBy(rule.ownerId, uploadRules.ownerId)),
				'Counting the rules',
			);
			const isFull = existing.total >= maxRules;

			if (isFull) {
				return { status: STATUS.limitReached };
			}

			// Last in the order: a new rule never takes the place of one already working.
			const last = firstRow(
				await transaction
					.select({ position: sql<number>`coalesce(max(${uploadRules.position}), 0)` })
					.from(uploadRules)
					.where(ownedBy(rule.ownerId, uploadRules.ownerId)),
				'Reading the last position',
			);
			const position = last.position + 1;
			const inserted = await transaction
				.insert(uploadRules)
				.values({ ...rule, position })
				.returning({ id: uploadRules.id });
			const ruleId = ruleIdSchema.parse(firstRow(inserted, 'Inserting the rule').id);
			const view = await findView(transaction, rule.ownerId, ruleId);

			if (view === null) {
				throw new Error(`Rule ${ruleId} is gone right after it was made`);
			}

			return { status: STATUS.created, rule: view };
		});
	}

	// A new folder is checked in the same statement that sets it: the owner's, outside the trash.
	async function update(ownerId: UserId, ruleId: RuleId, changes: RuleChanges): Promise<RuleView | null> {
		const isOwnRule = and(eq(uploadRules.id, ruleId), ownedBy(ownerId, uploadRules.ownerId));
		const isOwnFolder =
			changes.destinationId === undefined
				? undefined
				: sql`exists (select 1 from ${nodes} where ${and(eq(nodes.id, changes.destinationId), reachableBy(ownerId), isOpenFolder)})`;
		const updated = await database
			.update(uploadRules)
			.set(changes)
			.where(and(isOwnRule, isOwnFolder))
			.returning({ id: uploadRules.id });

		return updated.length === 0 ? null : findView(database, ownerId, ruleId);
	}

	// Under the owner's lock, so two moves at once cannot leave two rules in one place.
	function move(ownerId: UserId, ruleId: RuleId, direction: RuleMove): Promise<RuleView | null> {
		return database.transaction(async (transaction) => {
			await lockOwner(transaction, ownerId);

			const ordered = await transaction
				.select({ id: uploadRules.id, position: uploadRules.position })
				.from(uploadRules)
				.where(ownedBy(ownerId, uploadRules.ownerId))
				.orderBy(asc(uploadRules.position), asc(uploadRules.id));
			const index = ordered.findIndex((rule) => rule.id === ruleId);
			const current = ordered[index];
			const neighbour = ordered[direction === RULE_MOVE.up ? index - 1 : index + 1];

			if (current === undefined) {
				return null;
			}

			if (neighbour !== undefined) {
				await transaction
					.update(uploadRules)
					.set({ position: neighbour.position })
					.where(eq(uploadRules.id, current.id));
				await transaction
					.update(uploadRules)
					.set({ position: current.position })
					.where(eq(uploadRules.id, neighbour.id));
			}

			return findView(transaction, ownerId, ruleId);
		});
	}

	async function listRootFiles(ownerId: UserId): Promise<ReadonlyArray<RootFile>> {
		const root = alias(nodes, 'root');
		const rows = await database
			.select({ id: nodes.id, parentId: root.id, name: nodes.name, contentType: nodes.contentType })
			.from(nodes)
			.innerJoin(root, and(eq(root.id, nodes.parentId), isNull(root.parentId)))
			.where(and(reachableBy(ownerId), eq(nodes.kind, NODE_KIND.file), isVisible));

		return rows.flatMap((row) =>
			row.contentType === null
				? []
				: [{ id: toNodeId(row.id), parentId: toNodeId(row.parentId), name: row.name, contentType: row.contentType }],
		);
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
	const [row] = await selectRules(executor).where(
		and(eq(uploadRules.id, ruleId), ownedBy(ownerId, uploadRules.ownerId)),
	);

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
