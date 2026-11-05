import { and, eq, isNull, sql } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import { isOutsideTrash, ownedBy } from './access';
import type { Executor } from './accountUsage';
import { toNodeId } from './rowMapping';
import { nodes } from './schema';

// Where a name is looked for: a folder of one owner.
export type NamePlace = {
	readonly ownerId: UserId;
	readonly parentId: NodeId;
};

export type NameHolderRow = {
	readonly id: NodeId;
	readonly kind: 'folder' | 'file';
	readonly status: 'pending' | 'ready' | null;
};

// The unique index decides what holds a name: anything outside the trash, pending uploads included,
// except the uploads of a new version.
export async function findNameHolder(executor: Executor, place: NamePlace, name: string): Promise<NameHolderRow | null> {
	const holdsName = and(
		ownedBy(place.ownerId),
		eq(nodes.parentId, place.parentId),
		isOutsideTrash,
		isNull(nodes.replacesId),
		sql`${nodes.nameKey} = lower(${name})`,
	);
	const [row] = await executor.select({ id: nodes.id, kind: nodes.kind, status: nodes.status }).from(nodes).where(holdsName);

	return row === undefined ? null : { ...row, id: toNodeId(row.id) };
}
