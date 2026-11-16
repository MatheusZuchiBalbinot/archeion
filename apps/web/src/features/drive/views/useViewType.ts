import { useState } from 'react';
import { useSearchParams } from 'react-router';

import type { ItemType } from '@archeion/shared';

import { VIEW_TYPE_PARAM } from '@/constants/archeion';
import { toItemType } from '@/domain/folders/itemType';
import { useAddressMirror } from '@/hooks/useAddressMirror';

export type ViewType = {
	readonly type: ItemType | null;
	readonly setType: (type: ItemType | null) => void;
};

/**
 * The kind of item a view is narrowed to, read from the address once and kept there, so a reload
 * keeps it.
 */
export function useViewType(): ViewType {
	const [searchParams] = useSearchParams();
	const [type, setType] = useState(() => toItemType(searchParams.get(VIEW_TYPE_PARAM)));

	useAddressMirror({ [VIEW_TYPE_PARAM]: type });

	return { type, setType };
}
