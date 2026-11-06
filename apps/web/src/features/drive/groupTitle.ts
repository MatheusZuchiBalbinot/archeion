import type { TFunction } from 'i18next';

import { GROUP_BY } from '@/constants/archeion';
import type { GroupLabel } from '@/features/viewMode/itemGroups/itemGroups';
import { assertUnreachable } from '@/lib/assertUnreachable';

// The heading of a group of items; the single group of an ungrouped list has none.
export function groupTitleOf(label: GroupLabel, t: TFunction): string | null {
	if (label.by === GROUP_BY.none) {
		return null;
	}

	if (label.by === GROUP_BY.kind) {
		return t(`grouping.kinds.${label.kind}`);
	}

	if (label.by === GROUP_BY.modified) {
		return t(`grouping.buckets.${label.bucket}`);
	}

	return assertUnreachable(label);
}
