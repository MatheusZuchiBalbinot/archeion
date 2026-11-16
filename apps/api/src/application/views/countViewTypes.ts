import type { UserId } from '@archeion/shared';

import type { ItemTypeCounts } from '../shared/itemTypeCounts';
import type { DriveViews, TypedView } from './driveViews';

export type CountViewTypes = (ownerId: UserId, view: TypedView) => Promise<ItemTypeCounts>;

export function buildCountViewTypes(views: DriveViews): CountViewTypes {
	return function countViewTypes(ownerId: UserId, view: TypedView): Promise<ItemTypeCounts> {
		return views.countTypes(ownerId, view);
	};
}
