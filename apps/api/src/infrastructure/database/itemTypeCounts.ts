import { sql, type SQL } from 'drizzle-orm';

import { ITEM_TYPE, type ItemType } from '@archeion/shared';

import { itemTypeIs } from './nodeFilters';

type CountColumns = Readonly<Record<ItemType, SQL<number>>>;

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

function countOf(type: ItemType): SQL<number> {
	return sql<number>`count(*) filter (where ${itemTypeIs(type) ?? sql`true`})`.mapWith(Number);
}
