import { fileCategoryOf, MS_PER_DAY, NODE_KIND, type FileCategory } from '@archeion/shared';

import { GROUP_BY } from '@/constants/archeion';
import { assertUnreachable } from '@/lib/assertUnreachable';

export type GroupBy = 'none' | 'kind' | 'modified';

export type ItemKind = 'folder' | FileCategory;

// How long ago something changed, in the words the known drives use, by local calendar day.
export type ModifiedBucket = 'today' | 'yesterday' | 'week' | 'month' | 'older';

export type GroupLabel = { by: 'none' } | { by: 'kind'; kind: ItemKind } | { by: 'modified'; bucket: ModifiedBucket };

export type ItemGroup<TItem> = {
	readonly key: string;
	readonly label: GroupLabel;
	readonly items: ReadonlyArray<TItem>;
};

// What grouping needs of an item.
export type GroupedNode = {
	readonly kind: 'folder' | 'file';
	readonly name: string;
	readonly updatedAt: string;
};

export type GroupItemsInput<TItem> = {
	readonly items: ReadonlyArray<TItem>;
	readonly by: GroupBy;
	readonly nodeOf: (item: TItem) => GroupedNode;
	readonly now: Date;
};

export const GROUP_BY_OPTIONS: ReadonlyArray<GroupBy> = ['none', 'kind', 'modified'];

// Folders first, as in every listing, then the kinds of file as the filters list them.
const KIND_ORDER: ReadonlyArray<ItemKind> = ['folder', 'document', 'spreadsheet', 'presentation', 'image', 'video', 'archive', 'other'];
const BUCKET_ORDER: ReadonlyArray<ModifiedBucket> = ['today', 'yesterday', 'week', 'month', 'older'];
const WEEK_DAYS = 7;
const MONTH_DAYS = 30;

export function isGroupBy(value: unknown): value is GroupBy {
	return GROUP_BY_OPTIONS.some((option) => option === value);
}

/**
 * The items split into headed groups, in a fixed order of groups; inside a group they keep the
 * order they came in (the server's). Without grouping, one group with everything.
 */
export function groupItems<TItem>({ items, by, nodeOf, now }: GroupItemsInput<TItem>): ReadonlyArray<ItemGroup<TItem>> {
	if (by === GROUP_BY.none) {
		return [{ key: 'all', label: { by: 'none' }, items }];
	}

	if (by === GROUP_BY.kind) {
		return collect(items, KIND_ORDER, (item) => kindOf(nodeOf(item))).map(({ key, items: grouped }) => ({
			key,
			label: { by: 'kind', kind: key },
			items: grouped,
		}));
	}

	if (by === GROUP_BY.modified) {
		return collect(items, BUCKET_ORDER, (item) => modifiedBucketOf(new Date(nodeOf(item).updatedAt), now)).map(({ key, items: grouped }) => ({
			key,
			label: { by: 'modified', bucket: key },
			items: grouped,
		}));
	}

	return assertUnreachable(by);
}

/**
 * Which bucket a moment falls in, counted in whole local days back from today: a change late last
 * night is "yesterday" even if it was an hour ago.
 */
export function modifiedBucketOf(date: Date, now: Date): ModifiedBucket {
	const daysAgo = calendarDaysBetween(date, now);

	if (daysAgo <= 0) {
		return 'today';
	}

	if (daysAgo === 1) {
		return 'yesterday';
	}

	if (daysAgo < WEEK_DAYS) {
		return 'week';
	}

	if (daysAgo < MONTH_DAYS) {
		return 'month';
	}

	return 'older';
}

function kindOf(node: GroupedNode): ItemKind {
	return node.kind === NODE_KIND.folder ? 'folder' : fileCategoryOf(node.name);
}

function collect<TItem, TKey extends string>(
	items: ReadonlyArray<TItem>,
	order: ReadonlyArray<TKey>,
	keyOf: (item: TItem) => TKey,
): ReadonlyArray<{ key: TKey; items: ReadonlyArray<TItem> }> {
	return order.map((key) => ({ key, items: items.filter((item) => keyOf(item) === key) })).filter((group) => group.items.length > 0);
}

// Days between two local midnights, so daylight saving time does not shift the count.
function calendarDaysBetween(earlier: Date, later: Date): number {
	const from = Date.UTC(earlier.getFullYear(), earlier.getMonth(), earlier.getDate());
	const to = Date.UTC(later.getFullYear(), later.getMonth(), later.getDate());

	return Math.round((to - from) / MS_PER_DAY);
}
