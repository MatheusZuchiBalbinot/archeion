import { and, isNull } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import { ownedBy } from './access';
import type { Executor } from './database';
import { toNodeId } from './rowMapping';
import { nodes } from './schema';

const ROOT_FOLDER_NAME = '';

/**
 * The account's root folder, made if it has none yet: the unique index on the owner's root lets two
 * calls at once make one.
 */
export async function ensureRootFolder(executor: Executor, userId: UserId): Promise<NodeId> {
	const root = { ownerId: userId, parentId: null, kind: 'folder' as const, name: ROOT_FOLDER_NAME };

	await executor.insert(nodes).values(root).onConflictDoNothing();

	const [row] = await executor
		.select({ id: nodes.id })
		.from(nodes)
		.where(and(ownedBy(userId), isNull(nodes.parentId)));

	if (row === undefined) {
		throw new Error('The account has no root folder');
	}

	return toNodeId(row.id);
}
