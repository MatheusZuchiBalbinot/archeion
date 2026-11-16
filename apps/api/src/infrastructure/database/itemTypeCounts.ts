import { sql, type SQL } from 'drizzle-orm';

import { ITEM_TYPE, type ItemType } from '@archeion/shared';

import type { ItemTypeCounts } from '../../application/shared/itemTypeCounts';
import { itemTypeIs } from './nodeFilters';

type CountColumns = Readonly<Record<ItemType, SQL<number>>>;

/**
 * The columns that count the rows of a query by the kind of `nodes`, every kind in one pass.
 */
export function itemTypeCountColumns(): CountColumns {
	return {
		folder: countOf(ITEM_TYPE.folder),
		image: countOf(ITEM_TYPE.image),
		video: countOf(ITEM_TYPE.video),
		document: countOf(ITEM_TYPE.document),
		spreadsheet: countOf(ITEM_TYPE.spreadsheet),
		presentation: countOf(ITEM_TYPE.presentation),
		archive: countOf(ITEM_TYPE.archive),
	};
}

// An aggregate without a group by always answers one row, zeros when nothing matches.
export function firstCounts(rows: ReadonlyArray<ItemTypeCounts>): ItemTypeCounts {
	const [counts] = rows;

	if (counts === undefined) {
		throw new Error('A count without a group by answered no row');
	}

	return counts;
}

function countOf(type: ItemType): SQL<number> {
	return sql<number>`count(*) filter (where ${itemTypeIs(type) ?? sql`true`})`.mapWith(Number);
}
