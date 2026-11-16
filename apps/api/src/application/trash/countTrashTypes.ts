import type { UserId } from '@archeion/shared';

import type { ItemTypeCounts } from '../shared/itemTypeCounts';
import type { TrashRepository } from './trashRepository';

export type CountTrashTypesInput = {
	readonly ownerId: UserId;
	// Part of the name typed in the trash's filter, or null for all.
	readonly text: string | null;
};

export type CountTrashTypes = (input: CountTrashTypesInput) => Promise<ItemTypeCounts>;

export function buildCountTrashTypes(trash: TrashRepository): CountTrashTypes {
	return function countTrashTypes(input: CountTrashTypesInput): Promise<ItemTypeCounts> {
		return trash.countBatchTypes(input.ownerId, input.text);
	};
}
