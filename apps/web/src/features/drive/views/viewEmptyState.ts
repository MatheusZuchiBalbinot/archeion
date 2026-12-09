import type { TFunction } from 'i18next';
import { SearchX } from 'lucide-react';

import type { EmptyState } from '../driveItems/DriveItems';
import type { ViewType } from './useViewType';

export function viewEmptyState(viewType: ViewType, unfiltered: EmptyState, t: TFunction): EmptyState {
	if (viewType.type === null) {
		return unfiltered;
	}

	const action = { label: t('folders.filter.clear'), onClick: () => viewType.setType(null) };

	return { icon: SearchX, title: t('views.typeEmpty'), text: t('views.typeEmptyHint'), action };
}
