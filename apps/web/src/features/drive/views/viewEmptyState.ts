import type { TFunction } from 'i18next';
import { SearchX } from 'lucide-react';

import type { EmptyState } from '../driveItems/DriveItems';
import type { ViewType } from './useViewType';

/**
 * What an empty view says: its own words when nothing narrows it, or that nothing is of the kind
 * picked, with a way out of the filter.
 */
export function viewEmptyState(viewType: ViewType, unfiltered: EmptyState, t: TFunction): EmptyState {
	if (viewType.type === null) {
		return unfiltered;
	}

	const action = { label: t('folders.filter.clear'), onClick: () => viewType.setType(null) };

	return { icon: SearchX, title: t('views.typeEmpty'), text: t('views.typeEmptyHint'), action };
}
