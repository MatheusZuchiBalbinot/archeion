import { sql, type SQL } from 'drizzle-orm';

import type { NodeId, UserId } from '@archeion/shared';

import { notTrashedIn, reachableIn } from './access';

/**
 * The ids of a folder and of everything under it, outside the trash, as a subquery. A folder the
 * person does not reach gives none.
 */
export function subtreeIdsOf(ownerId: UserId, folderId: NodeId): SQL {
	return sql`
		with recursive subtree as (
			select id from nodes where id = ${folderId} and ${reachableIn('nodes', ownerId)} and ${notTrashedIn('nodes')}
			union all
			select child.id from nodes child join subtree on child.parent_id = subtree.id where ${notTrashedIn('child')}
		)
		select id from subtree
	`;
}
