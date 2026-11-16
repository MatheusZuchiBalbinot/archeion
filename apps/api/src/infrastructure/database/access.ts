import { and, eq, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';

import type { UserId } from '@archeion/shared';

import { nodes, users } from './schema';

/**
 * The one place that says which items a person may reach and whose rows are, for every table. Today
 * the two are the same, as only an item's owner reaches it. Sharing with other people changes
 * `reachableBy` alone: what is read or changed through the drive. What stays the owner's whoever
 * reaches it (the root folder, the quota, the storage page, the trash, pending uploads, links,
 * collections, rules, notes, sessions, the trail) goes by `ownedBy`, with the table's own column.
 */
// The owner column is `nodes.owner_id` unless the query reads `nodes` under another name (a twin).
export function reachableBy(viewer: UserId, ownerColumn: AnyPgColumn = nodes.ownerId): SQL {
	return eq(ownerColumn, viewer);
}

export function ownedBy(ownerId: UserId, ownerColumn: AnyPgColumn = nodes.ownerId): SQL {
	return eq(ownerColumn, ownerId);
}

// An item joined to the person it belongs to, to find each person's own (their root folder).
export const isOwnersNode = eq(nodes.ownerId, users.id);

// Any row joined to the person it belongs to, for the reads that go through every owner at once (the
// recount of the usage counters). The column is that of the table or of a subquery grouped by owner.
export function belongsToUser(ownerColumn: AnyPgColumn): SQL {
	return eq(ownerColumn, users.id);
}

// Outside the trash, pending uploads included: what holds a name in its folder. The column is
// `nodes.deleted_at` unless the query reads `nodes` under another name (the origin of a trashed item).
export function notTrashed(deletedAtColumn: AnyPgColumn = nodes.deletedAt): SQL {
	return isNull(deletedAtColumn);
}

export function inTrash(deletedAtColumn: AnyPgColumn = nodes.deletedAt): SQL {
	return isNotNull(deletedAtColumn);
}

export const isOutsideTrash = notTrashed();

// A folder that can still receive items.
export const isOpenFolder = and(eq(nodes.kind, 'folder'), isOutsideTrash);

// What the drive shows of an item at all: a folder, or a file whose upload was checked, outside the trash.
export const isVisible = and(or(eq(nodes.kind, 'folder'), eq(nodes.status, 'ready')), isOutsideTrash);

// The same rules inside raw SQL, where `nodes` goes by a name of the query's own (`child`, `top`).
export function reachableIn(name: string, viewer: UserId): SQL {
	return sql`${sql.identifier(name)}.owner_id = ${viewer}`;
}

export function ownedIn(name: string, ownerId: UserId): SQL {
	return sql`${sql.identifier(name)}.owner_id = ${ownerId}`;
}

// What the drive shows, as `isVisible` says it, of `nodes` read under another name.
export function visibleIn(name: string): SQL {
	const table = sql.identifier(name);

	return sql`${table}.deleted_at is null and (${table}.kind = 'folder' or ${table}.status = 'ready')`;
}

export function notTrashedIn(name: string): SQL {
	return sql`${sql.identifier(name)}.deleted_at is null`;
}

export function trashedIn(name: string): SQL {
	return sql`${sql.identifier(name)}.deleted_at is not null`;
}
